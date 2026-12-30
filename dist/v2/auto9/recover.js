import {focal35,lens} from './lens.js'
import {cut as saliency} from './saliency.js'
import {cutNine} from './refine.js'
import {orbit} from './orbit.js'
import {guard} from './guard.js'
import {checkSurface} from './components.js'
import {diagnostics} from './check.js'
import {carve} from '../reconstruction/visual-hull.js'
import {surfaceNets} from '../reconstruction/surface-nets.js'
import {simplify} from '../reconstruction/simplify.js'
import {sharpen} from '../reconstruction/sharpen.js'
import {paint} from '../a2/paint.js'

// Decode within the worker. No pose table, existing mesh or EXIF GPS fields
// enter the geometry calculation. Use the displayed orientation of each JPEG.
async function decode(file){
  const mm=focal35(new Uint8Array(await file.slice(0,65536).arrayBuffer()))
  const source=await createImageBitmap(file)
  const ratio=1024/Math.max(source.width,source.height)
  const width=Math.round(source.width*ratio),height=Math.round(source.height*ratio)
  const bitmap=await createImageBitmap(source,{resizeWidth:width,resizeHeight:height,resizeQuality:'high'})
  source.close()
  const ctx=new OffscreenCanvas(width,height).getContext('2d')
  ctx.drawImage(bitmap,0,0);bitmap.close()
  return {width,height,mm,focal:lens(width,height,mm),rgba:ctx.getImageData(0,0,width,height).data}
}

export function reconstruct(views,{size=224,progress}={}){
  const solved=orbit(views,{progress:x=>progress?.('정렬',x)})
  const extent=.68,step=2*extent/(size-1)
  progress?.('정렬 검사',0)
  const {projected,carving,alignment}=guard(views,solved,extent,x=>progress?.('재정렬',x))
  const field=carve(carving,{size,extent,progress:x=>progress?.('윤곽 교차',x)})
  for(let i=0;i<field.length;i++)if(field[i]>0){
    const z=i/(size*size)|0,y=(i/size|0)%size,x=i%size
    if(!x||!y||!z||x===size-1||y===size-1||z===size-1)
      throw Error('자동 정렬 범위를 벗어났습니다. 구도와 사진 순서를 확인하세요.')
  }
  const raw=surfaceNets(field,{size,extent})
  if(!raw.indices.length)throw Error('윤곽이 일치하는 입체 영역이 없습니다. 배경과 촬영 순서를 확인하세요.')
  progress?.('메시',.5)
  const clean=checkSurface(raw,step,carving)
  // Edge collapses may leave a speck attached by only one vertex.
  const final=checkSurface(simplify(sharpen(clean.mesh,step),49500),step,carving)
  const mesh=final.mesh,removedSpecks=clean.removed+final.removed,phantoms=clean.phantoms+final.phantoms
  if(!mesh.indices.length||mesh.indices.length>150000)throw Error('메시를 생성하지 못했습니다. 전경의 노이즈를 확인하세요.')
  progress?.('색상 투영',.75)
  const {geometry,texture,unknown}=paint(mesh,projected,step,true)
  const reports=diagnostics(geometry,projected)
  const scores=reports.map(({iou,precision,recall},i)=>{
    const {matrix,eye,params,error,confidence,mm}=projected[i]
    return {iou,precision,recall,matrix,eye,params,error,confidence,mm}
  })
  const triangles=mesh.indices.length/3
  const warnings=[]
  const masks=views.map(v=>v.audit??null)
  if(removedSpecks)warnings.push('격자 3칸 이내의 분리 조각 '+removedSpecks+'개를 제거했습니다.')
  if(phantoms)warnings.push('윤곽이 겹치며 생긴 가짜 조각 '+phantoms+'개를 제거했습니다. 본체만으로 사진의 윤곽이 설명됩니다.')
  scores.forEach(({iou,error},i)=>{
    const audit=masks[i],reasons=alignment.checks[i].reasons
    if(audit?.flags.length){
      const action=audit.uncertain?'과도한 삭제 위험으로 자동 누끼 유지':audit.unresolved?'복구 불충분':'누끼 재검사'
      warnings.push((i+1)+'번 '+audit.flags.join(', ')+' · '+action)
    }
    if(reasons.length)warnings.push((i+1)+'번 '+reasons.join(', ')+' · 형상과 색상 계산에서 제외')
    if(iou<.85||error>.02*views[i].height)
      warnings.push((i+1)+'번 사진의 윤곽 차이가 큽니다. 촬영 각도와 배경 분리를 확인하세요.')
    if(!views[i].mm)warnings.push((i+1)+'번 사진에 환산 초점거리 정보가 없어 기본 화각을 사용했습니다.')
  })
  if(unknown>.05)warnings.push('색상을 확인할 수 없는 표면이 5%를 넘습니다.')
  return {geometry,texture,summary:{scores,triangles,unknown,warnings,masks,alignment,removedSpecks,phantoms},reports}
}

export async function prepareNine(files,{ort,weights,progress}={}){
  if(files.length!==9)throw Error('같은 자세의 사진 9장이 필요합니다.')
  const views=[]
  for(const [i,file] of files.entries()){
    try{views.push(await decode(file))}
    catch{throw Error((i+1)+'번 사진을 읽을 수 없습니다. 해당 사진을 바꿔 주세요.')}
  }
  const mismatch=views.findIndex(v=>v.width!==views[0].width||v.height!==views[0].height)
  if(mismatch>=0)throw Error('1번과 '+(mismatch+1)+'번 사진의 화면 비율이 다릅니다. 같은 화면 비율로 촬영해 주세요.')
  let fallback
  try{
    if(!ort||!weights)throw Error('ONNX 모델 미제공')
    const scores=await saliency(views,ort,weights,x=>progress?.('누끼',x*.85))
    views.forEach((v,i)=>v.prob=scores[i])
  }catch(e){fallback='경량 모델을 쓰지 못해 색상과 경계로 분리했습니다. '+e.message}
  progress?.('누끼',.9)
  const {masks,audits}=cutNine(views)
  views.forEach((v,i)=>{v.mask=masks[i];v.audit=audits[i];delete v.prob})
  return {views,fallback}
}

export async function restoreNine(files,{ort,weights,progress}={}){
  const {views,fallback}=await prepareNine(files,{ort,weights,progress})
  let result
  // Keep the masks with the error so the host can show which photo to retake.
  try{result=reconstruct(views,{progress})}catch(error){error.views=views;throw error}
  if(fallback)result.summary.warnings.unshift(fallback)
  return {...result,views}
}
