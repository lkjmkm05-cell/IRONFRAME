import {mend} from './holes.js'
import {threads} from './threads.js'

// 1024 해상도 ISNet으로 전경 확률을 구한다. WebGPU로 장당 약 1초가 걸린다.
// WebGPU가 없으면 CPU로 장당 약 14초, 여러 코어를 쓸 수 있으면 약 4초다.
// 확대해서 다시 볼 때 입력을 512나 768로 줄이면 빨라지지만, 두 로봇에서 지워진 장갑을 놓치고 진짜 틈을 메웠다.
const side=1024,n=side*side

export async function openModel(progress){
  // 코어 확인은 모델을 받는 동안 함께 한다.
  const cores=threads(),ort=await import('./vendor/ort.webgpu.min.mjs')
  // 여러 코어를 쓰면 이 파일이 워커로 다시 열린다. v=2는 격리 헤더 없이 저장된 응답을 피한다.
  const runtime=name=>new URL('./vendor/ort-wasm-simd-threaded.jsep.'+name,import.meta.url).href
  ort.env.wasm.wasmPaths={mjs:runtime('mjs?v=2'),wasm:runtime('wasm')}
  const response=await fetch(new URL('./vendor/isnet.onnx',import.meta.url))
  if(!response.ok)throw Error('배경 분리 모델을 받지 못했습니다.')
  const total=Number(response.headers.get('content-length'))||47e6,chunks=[]
  let size=0
  for(const reader=response.body.getReader();;){
    const {done,value}=await reader.read()
    if(done)break
    chunks.push(value)
    size+=value.length
    progress?.(Math.min(1,size/total))
  }
  const weights=new Uint8Array(await new Blob(chunks).arrayBuffer())
  ort.env.wasm.numThreads=await cores
  const open=provider=>ort.InferenceSession.create(weights,{executionProviders:[provider]})
  return {ort,open,gpu:!!globalThis.navigator?.gpu}
}

async function predict({ort,session},draw){
  const square=new OffscreenCanvas(side,side),context=square.getContext('2d',{willReadFrequently:true})
  context.imageSmoothingQuality='high'
  draw(context)
  const pixels=context.getImageData(0,0,side,side).data,plane=new Float32Array(3*n)
  for(let k=0;k<3;k++)for(let i=0;i<n;i++)plane[k*n+i]=pixels[4*i+k]/255-.5
  const output=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',plane,[1,3,side,side])})
  const map=output[session.outputNames[0]].data
  let low=Infinity,high=-Infinity
  for(const v of map){if(v<low)low=v;if(v>high)high=v}
  if(!(high-low>1e-5))throw Error('전경을 찾지 못했습니다.')
  return {map,low,scale:1/(high-low)}
}

async function infer(tool,image){
  const {width,height,rgba}=image,photo=new OffscreenCanvas(width,height)
  photo.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer,rgba.byteOffset,rgba.length),width,height),0,0)
  const {map,low,scale}=await predict(tool,c=>c.drawImage(photo,0,0,side,side))
  return foreground(resample(map,low,scale,width,height),width,height)
}

// 사진의 한 부분을 확대해 다시 판정한다.
function glance(zoom,{width,height,rgba,file}){
  let source
  return {
    close(){source?.close?.();source=null},
    async ask(area,flip){
      // 확대해 볼 때는 줄이기 전의 사진을 쓴다.
      if(file)source??=await createImageBitmap(file)
      else if(!source){
        source=new OffscreenCanvas(width,height)
        source.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba),width,height),0,0)
      }
      const k=source.width/width,{x,y,width:size}=area
      const {map,low,scale}=await zoom(c=>{
        if(flip)c.setTransform(-1,0,0,1,side,0)
        c.drawImage(source,x*k,y*k,size*k,size*k,0,0,side,side)
      })
      const pixel=v=>Math.max(0,Math.min(side-1,Math.floor(v/size*side)))
      return (u,v)=>{
        const i=pixel(u-x)
        return (map[pixel(v-y)*side+(flip?side-1-i:i)]-low)*scale
      }
    }
  }
}

export function resample(map,low,scale,width,height,size=side){
  const out=new Float32Array(width*height)
  for(let y=0;y<height;y++){
    const v=Math.min(size-1,Math.max(0,(y+.5)*size/height-.5)),j=Math.min(size-2,v|0),fy=v-j
    for(let x=0;x<width;x++){
      const u=Math.min(size-1,Math.max(0,(x+.5)*size/width-.5)),i=Math.min(size-2,u|0),fx=u-i,k=j*size+i
      out[y*width+x]=scale*((map[k]*(1-fx)+map[k+1]*fx)*(1-fy)+(map[k+size]*(1-fx)+map[k+size+1]*fx)*fy-low)
    }
  }
  return out
}

// 사진마다 전경 마스크를 구한다. engine()은 결과 화면에 보일 실행 방식이다.
// keep이면 다시 묻는 ask와 다 쓴 뒤 닫는 close를 함께 돌려준다.
export async function segment(images,progress,keep=false,{inspectHoles=true}={}){
  const model=await openModel(x=>progress?.('모델',x))
  // 그래픽 가속이 끊기면 끝낸 일은 그대로 두고 나머지만 CPU로 한다.
  const providers=model.gpu?['webgpu','wasm']:['wasm']
  let session
  async function close(){const old=session;session=null;await old?.release()}
  async function steady(job){
    for(;;)try{
      session??=await model.open(providers[0])
      return await job({ort:model.ort,session})
    }catch(error){
      await close().catch(()=>{})
      if(providers.length===1)throw error
      providers.shift()
    }
  }
  const zoom=draw=>steady(tool=>predict(tool,draw))
  const masks=[]
  let look,source
  const ask=(view,area,flip)=>{
    // 같은 사진을 이어서 물을 때 원본을 다시 풀지 않는다.
    if(source!==view.rgba){look?.close();look=glance(zoom,view);source=view.rgba}
    return look.ask(area,flip)
  }
  const finish=async()=>{look?.close();look=source=null;await close()}
  let held=false
  try{
    for(const image of images){
      masks.push(await steady(tool=>infer(tool,image)))
      progress?.('누끼',.9*masks.length/images.length)
    }
    if(inspectHoles)for(const [i,image] of images.entries()){
      const {width,height,rgba}=image
      // 확대해 보지 못하면 처음 분리한 결과를 그대로 쓴다.
      try{masks[i]=await mend({width,height,rgba,mask:masks[i]},(area,flip)=>ask(image,area,flip))}
      catch(error){console.warn('구멍을 다시 확인하지 못했습니다.',error)}
      progress?.('누끼',.9+.1*(i+1)/images.length)
    }
    const engine=()=>providers[0]==='webgpu'?'그래픽 가속':'CPU '+model.ort.env.wasm.numThreads+'코어'+(model.gpu?', 그래픽 가속 중단':'')
    if(!keep)return {masks,engine}
    held=true
    return {masks,engine,ask,close:finish}
  }finally{if(!held)await finish()}
}

// 어두운 날개처럼 확신이 낮은 부분도 남기고, 본체와 떨어진 작은 잡티만 지운다.
export function foreground(prob,w,h){
  const n=w*h,mask=new Uint8Array(n),r=2
  for(let i=0;i<n;i++)mask[i]=prob[i]>.15?1:0
  // 한두 픽셀의 틈만 메운다.
  const pass=(input,step,limit,value)=>{
    const out=input.slice()
    for(let i=0;i<n;i++)if(input[i]!==value)for(let d=1;d<=r;d++){
      const a=limit(i,-d),b=limit(i,d)
      if(a>=0&&input[a]===value||b>=0&&input[b]===value){out[i]=value;break}
    }
    return out
  }
  const across=(i,d)=>{const x=i%w+d;return x<0||x>=w?-1:i+d},down=(i,d)=>{const k=i+d*w;return k<0||k>=n?-1:k}
  let closed=pass(pass(mask,1,across,1),w,down,1)
  closed=pass(pass(closed,1,across,0),w,down,0)
  const group=new Int32Array(n),queue=new Int32Array(n),areas=[0],sure=[0]
  for(let start=0;start<n;start++){
    if(!closed[start]||group[start])continue
    const id=areas.length
    let end=1,total=0
    queue[0]=start;group[start]=id
    for(let t=0;t<end;t++){
      const i=queue[t],x=i%w
      total+=prob[i]
      for(const k of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(k>=0&&k<n&&closed[k]&&!group[k]){group[k]=id;queue[end++]=k}
    }
    areas.push(end);sure.push(total/end)
  }
  const main=Math.max(...areas)
  for(let i=0;i<n;i++){
    const id=group[i]
    closed[i]=id&&(areas[id]===main||areas[id]>.015*main&&sure[id]>.5)?1:0
  }
  return closed
}
