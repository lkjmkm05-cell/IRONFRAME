import {segment} from '../auto9/isnet.js'
import {bounds,inward,outline} from './outline.js'

async function read(file){
  const bitmap=await createImageBitmap(file)
  try{
    const k=Math.min(1,1024/Math.max(bitmap.width,bitmap.height))
    const width=Math.max(1,Math.round(k*bitmap.width)),height=Math.max(1,Math.round(k*bitmap.height))
    const ctx=new OffscreenCanvas(width,height).getContext('2d',{willReadFrequently:true})
    ctx.drawImage(bitmap,0,0,width,height)
    return {width,height,rgba:ctx.getImageData(0,0,width,height).data}
  }finally{bitmap.close()}
}

async function texture({width,height,rgba},mask,box){
  const from=inward(mask,width,height)
  const {w,h,left,top}=box,canvas=new OffscreenCanvas(w,h),ctx=canvas.getContext('2d')
  const image=ctx.createImageData(w,h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=from[(top+y)*width+left+x]
    image.data.set(rgba.subarray(4*i,4*i+4),4*(y*w+x))
  }
  ctx.putImageData(image,0,0)
  return canvas.convertToBlob({type:'image/png'})
}
onmessage=async ({data:{files,type}})=>{
  try{
    if(!files.side)throw Error('옆면 사진을 넣어 주세요.')
    const names=['side','back','top'].filter(k=>files[k]),images=[]
    for(const name of names)images.push(await read(files[name]))
    const {masks}=await segment(images,(stage,t)=>postMessage({progress:stage==='모델'?'배경 분리 준비 중':'배경 분리 중 · '+Math.round(t*100)+'%'}),false,{inspectHoles:false})
    postMessage({progress:'윤곽에 두께와 사진 색을 입히는 중'})
    const start=performance.now(),side=images[0]
    const boxes=images.map(({width,height},i)=>bounds(masks[i],width,height))
    const top=boxes[names.indexOf('top')]
    const thin=top?Math.min(top.w,top.h)/Math.max(top.w,top.h):undefined
    const mesh=outline(masks[0],side.width,side.height,type,thin)
    const back=names.indexOf('back')
    const result={type,mesh,side:await texture(side,masks[0],boxes[0]),
      back:back<0?null:await texture(images[back],masks[back],boxes[back])}
    result.milliseconds=performance.now()-start
    postMessage({result},[mesh.position.buffer,mesh.indices.buffer,mesh.uv.buffer])
  }catch(e){postMessage({error:'무기를 만들지 못했습니다. '+e.message})}
}
