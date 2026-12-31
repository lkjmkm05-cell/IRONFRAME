// 1024 해상도 ISNet으로 전경 확률을 구한다. WebGPU로 장당 약 1초, 없으면 CPU로 장당 약 14초가 걸린다.
const side=1024,n=side*side

export async function openModel(progress){
  const ort=await import('./vendor/ort.webgpu.min.mjs')
  ort.env.wasm.numThreads=1
  ort.env.wasm.wasmPaths=new URL('./vendor/',import.meta.url).href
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
  const open=provider=>ort.InferenceSession.create(weights,{executionProviders:[provider]})
  return {ort,open,gpu:!!globalThis.navigator?.gpu}
}

async function infer({ort,session},{width,height,rgba}){
  const photo=new OffscreenCanvas(width,height)
  photo.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer,rgba.byteOffset,rgba.length),width,height),0,0)
  const square=new OffscreenCanvas(side,side),context=square.getContext('2d',{willReadFrequently:true})
  context.imageSmoothingQuality='high'
  context.drawImage(photo,0,0,side,side)
  const pixels=context.getImageData(0,0,side,side).data,plane=new Float32Array(3*n)
  for(let k=0;k<3;k++)for(let i=0;i<n;i++)plane[k*n+i]=pixels[4*i+k]/255-.5
  const output=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',plane,[1,3,side,side])})
  const map=output[session.outputNames[0]].data
  let low=Infinity,high=-Infinity
  for(const v of map){if(v<low)low=v;if(v>high)high=v}
  if(!(high-low>1e-5))throw Error('전경을 찾지 못했습니다.')
  return resample(map,low,1/(high-low),width,height)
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

export async function segment(images,progress){
  const model=await openModel(x=>progress?.('모델',x))
  const run=async provider=>{
    const session=await model.open(provider),maps=[]
    try{
      for(const image of images){
        maps.push(await infer({ort:model.ort,session},image))
        progress?.('누끼',maps.length/images.length)
      }
      return maps
    }finally{await session.release()}
  }
  if(model.gpu)try{return await run('webgpu')}catch{}
  return run('wasm')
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
