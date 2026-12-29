import {assemble} from './fit.js'
import {orbit} from '../auto9/orbit.js'
import {lens,focal35} from '../auto9/lens.js'

async function read(file){
  const source=await createImageBitmap(file)
  const scale=1024/Math.max(source.width,source.height)
  const width=Math.round(scale*source.width),height=Math.round(scale*source.height)
  const bitmap=await createImageBitmap(source,{resizeWidth:width,resizeHeight:height,resizeQuality:'high'})
  source.close()
  const ctx=new OffscreenCanvas(width,height).getContext('2d')
  ctx.drawImage(bitmap,0,0)
  bitmap.close()
  return {width,height,rgba:ctx.getImageData(0,0,width,height).data}
}
async function pair(photo,binary){
  const v=await read(photo)
  const matte=await read(binary)
  if(matte.width!==v.width||matte.height!==v.height)throw Error('원본과 누끼의 화면 비율을 확인하세요.')
  const mask=new Uint8Array(v.width*v.height)
  for(let i=0;i<mask.length;i++)mask[i]=Number(matte.rgba[4*i]>127&&matte.rgba[4*i+3]>127)
  const mm=focal35(new Uint8Array(await photo.slice(0,65536).arrayBuffer()))
  return {...v,mask,focal:lens(v.width,v.height,mm)}
}
export async function build({photos,masks,guides,cameras,size},progress){
  if(photos?.length!==9||masks?.length!==9)throw Error('원본과 이진 마스크가 각각 9장 필요합니다.')
  const views=[]
  for(let i=0;i<9;i++)views.push(await pair(photos[i],masks[i]))
  progress?.('정렬')
  const calibration=cameras??orbit(views)
  if(calibration.length!==9)throw Error('사진별 카메라가 필요합니다.')
  for(const [i,{matrix,eye,confidence}] of calibration.entries()){
    Object.assign(views[i],{matrix,eye,confidence})
  }
  return assemble(views,guides,{size,progress})
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=async({data})=>{
    try{
      const {model,atlas}=await build(data,stage=>self.postMessage({stage}))
      const buffers=model.pieces.flatMap(({position,uv,flag})=>[position.buffer,uv.buffer,flag.buffer])
      self.postMessage({model,atlas},[...buffers,atlas.data.buffer])
    }catch(error){self.postMessage({error:error.message})}
  }
}
