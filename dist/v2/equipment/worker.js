import {segment} from '../auto9/isnet.js'
import {bounds,inward,outline} from './outline.js'
import {profile,relief} from './relief.js'
import {tilt,turnedSize,turnMask,facing,facingTurn,gunHold,thickness} from './align.js'

async function read(file,part){
  const bitmap=await createImageBitmap(file)
  try{
    const {x,y,w,h}=part??{x:0,y:0,w:1,h:1},W=w*bitmap.width,H=h*bitmap.height
    const k=Math.min(1,1024/Math.max(W,H))
    const width=Math.max(1,Math.round(k*W)),height=Math.max(1,Math.round(k*H))
    const ctx=new OffscreenCanvas(width,height).getContext('2d',{willReadFrequently:true})
    ctx.drawImage(bitmap,x*bitmap.width,y*bitmap.height,W,H,0,0,width,height)
    return {width,height,rgba:ctx.getImageData(0,0,width,height).data}
  }finally{bitmap.close()}
}

// 부품이 사진의 일부만 차지하면 그 둘레만 잘라 다시 본다. 갈라진 총구 같은 가는 틈이 드러난다.
function around(mask,width,height){
  const b=bounds(mask,width,height),long=Math.max(b.w,b.h),pad=.1*long
  const size=(n,full)=>Math.min(full,Math.max(n+2*pad,.6*long)),w=size(b.w,width),h=size(b.h,height)
  const x=Math.max(0,Math.min(width-w,b.left+b.w/2-w/2)),y=Math.max(0,Math.min(height-h,b.top+b.h/2-h/2))
  return Math.max(w/width,h/height)>.93?null:{x:x/width,y:y/height,w:w/width,h:h/height}
}
// 잘라 본 결과가 처음과 다른 물체면 처음 것을 쓴다.
function agrees(old,{width,height},part,mask,w,h){
  let both=0,any=0
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
    const a=old[Math.min(height-1,Math.floor((part.y+(y+.5)/h*part.h)*height))*width+Math.min(width-1,Math.floor((part.x+(x+.5)/w*part.w)*width))],b=mask[y*w+x]
    both+=a&b;any+=a|b
  }
  return any>0&&both/any>.7
}
// 사진과 마스크를 함께 돌려 부품을 반듯하게 놓는다.
function straight({width,height,rgba},mask,type){
  const angle=tilt(mask,width,height,type)
  return angle?rotate({width,height,rgba,mask},angle):{width,height,rgba,mask}
}
function rotate({width,height,rgba,mask},angle){
  const source=new OffscreenCanvas(width,height),size=turnedSize(width,height,angle)
  source.getContext('2d').putImageData(new ImageData(rgba,width,height),0,0)
  const ctx=new OffscreenCanvas(size.width,size.height).getContext('2d',{willReadFrequently:true})
  ctx.translate(size.width/2,size.height/2);ctx.rotate(angle);ctx.translate(-width/2,-height/2)
  ctx.drawImage(source,0,0)
  return {...turnMask(mask,width,height,angle),rgba:ctx.getImageData(0,0,size.width,size.height).data}
}
// 앞면 상자와 같은 크기로 색을 뜬다. 뒷면은 앞면의 같은 자리에 오도록 뒤집어 읽는다.
async function texture({width,height,rgba,mask},box,{w,h}=box,{mx=false,my=false}={}){
  const from=inward(mask,width,height),canvas=new OffscreenCanvas(w,h),ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=(x+.5)/w,v=(y+.5)/h
    const sx=Math.min(box.w-1,Math.floor((mx?1-u:u)*box.w)),sy=Math.min(box.h-1,Math.floor((my?1-v:v)*box.h))
    const i=from[(box.top+sy)*width+box.left+sx]
    image.data.set(rgba.subarray(4*i,4*i+4),4*(y*w+x))
  }
  ctx.putImageData(image,0,0)
  return canvas.convertToBlob({type:'image/png'})
}
onmessage=async ({data:{files,type}})=>{
  try{
    if(!files.side)throw Error('첫 번째 사진을 넣어 주세요.')
    const names=['side','back','top'].filter(k=>files[k]),images=[]
    for(const name of names)images.push(await read(files[name]))
    const {masks}=await segment(images,(stage,t)=>postMessage({progress:stage==='모델'?'배경 분리 준비 중':'배경 분리 중 · '+Math.round(t*100)+'%'}),false,{inspectHoles:false})
    const parts=names.map((name,i)=>{
      if(name==='top')return null
      try{return around(masks[i],images[i].width,images[i].height)}catch{return null}
    }),again=parts.flatMap((p,i)=>p?[i]:[])
    if(again.length)try{
      const near=[]
      for(const i of again)near.push(await read(files[names[i]],parts[i]))
      const closer=await segment(near,(stage,t)=>postMessage({progress:'윤곽 다시 확인 중 · '+Math.round(t*100)+'%'}),false,{inspectHoles:false})
      again.forEach((i,k)=>{
        if(!agrees(masks[i],images[i],parts[i],closer.masks[k],near[k].width,near[k].height))return
        images[i]=near[k];masks[i]=closer.masks[k]
      })
    }catch{}
    postMessage({progress:'윤곽에 두께와 사진 색을 입히는 중'})
    const start=performance.now(),notes=[],at=name=>names.indexOf(name)
    const side=straight(images[0],masks[0],type),box=bounds(side.mask,side.width,side.height)
    // 선택 사진을 못 쓰더라도 옆면만으로 만든다.
    let thin,back=null,shape
    if(at('top')>0)try{const {width,height}=images[at('top')];if(type==='shield')shape=profile(masks[at('top')],width,height);else thin=thickness(masks[at('top')],width,height,type)}
    catch{notes.push('두께 사진에서 부품을 찾지 못해 기본 모양을 썼습니다.')}
    if(at('back')>0)try{
      let other=straight(images[at('back')],masks[at('back')],type)
      const lean=facingTurn(side,other)
      if(lean)other=rotate(other,lean)
      const face=facing(side,other)
      if(face.score<.6)throw Error()
      back=await texture(other,bounds(other.mask,other.width,other.height),box,face)
    }catch{notes.push('뒷면 사진의 모양이 앞면과 달라 앞면 색을 함께 썼습니다.')}
    if(type==='shield'){shape=relief(side.mask,side.width,side.height,shape);thin=shape.depth}
    const hold=type==='gun'?gunHold(side.mask,side.width,side.height):null
    const mesh=outline(side.mask,side.width,side.height,type,thin,shape)
    const result={type,mesh,side:await texture(side,box),back,hold,note:notes.join(' ')}
    result.milliseconds=performance.now()-start
    postMessage({result},[mesh.position.buffer,mesh.indices.buffer,mesh.uv.buffer])
  }catch(e){postMessage({error:'무기를 만들지 못했습니다. '+e.message})}
}
