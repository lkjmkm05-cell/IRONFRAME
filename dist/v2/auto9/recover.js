import {focal35,lens} from './lens.js'
import {cut as saliency} from './saliency.js'
import {cutNine} from './refine.js'
import {segment} from './isnet.js'
import {align} from './order.js'
import {recall} from './recall.js'
import {inspectSet,exclusions,foregroundIssue,problem,caution} from '../auto/checks.js'
import {guard,eased,loosened} from './guard.js'
import {checkSurface} from './components.js'
import {diagnostics} from './check.js'
import {carve} from '../reconstruction/visual-hull.js'
import {mouldHead,bodyFrame} from '../head/mould.js'
import {measureArms,uncover} from '../limb/arms.js'
import {propose,trim} from '../limb/outline.js'
import {fit} from '../artic/fit.js'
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
  try{
    const bitmap=await createImageBitmap(source,{resizeWidth:width,resizeHeight:height,resizeQuality:'high'})
    try{
      const ctx=new OffscreenCanvas(width,height).getContext('2d')
      ctx.drawImage(bitmap,0,0)
      return {file,width,height,mm,focal:lens(width,height,mm),rgba:ctx.getImageData(0,0,width,height).data}
    }finally{bitmap.close()}
  }finally{source.close()}
}

function touches(field,size){
  for(let i=0;i<field.length;i++)if(field[i]>0){
    const z=i/(size*size)|0,y=(i/size|0)%size,x=i%size
    if(!x||!y||!z||x===size-1||y===size-1||z===size-1)return true
  }
  return false
}
// 실제 프라모델의 날개나 등 장비는 윤곽을 교차하면 작은 틈으로 떨어질 수 있다. keepParts는 큰 조각을 버리지 않는다.
export const reconstruct=(input,options)=>finish(shape(input,options))
// 사진의 윤곽을 교차해 칸마다 안팎을 정한다. 표면은 finish가 만든다.
export function shape(input,{size=224,progress,keepParts=false,issue,recut,matched,head='auto'}={}){
  matched??=align(input,issue?issue.slot-1:-1,progress)
  // 간이 분리만 윗면과 둘레를 다르게 처리한다. 교정 후 원래 확률로 다시 검사한다.
  if(matched.message&&recut){
    const corrected=recut(matched.views)
    const check=align(corrected,issue?issue.slot-1:-1,progress)
    if(check.message)throw Error('사진 순서가 확실하지 않습니다. 정면부터 둘레 8장과 윗면 순서를 확인하세요.')
    Object.assign(matched,{views:check.views,solved:check.solved,eased:check.eased,loose:check.loose})
  }
  const {views,solved,order,message,lost,loose}=matched
  issue??=matched.issue
  let extent=.68
  progress?.('정렬 검사',0)
  const guarded=guard(views,solved,extent,x=>progress?.('재정렬',x),matched.loose?loosened:matched.eased&&eased)
  const {carving,alignment}=guarded
  // 정렬까지는 아홉 칸을 유지하고 형상과 색에는 통과한 시점만 보낸다.
  const projected=guarded.projected.flatMap((v,i)=>alignment.excluded===i+1?[]:[{...v,slot:i+1}])
  // 팔이나 날개를 벌린 폭이 키보다 넓은 기체는 공간을 넓혀 다시 만든다.
  let field
  for(const room of [.68,.8,.95]){
    extent=room
    field=carve(carving,{size,extent,progress:x=>progress?.('윤곽 교차',x)})
    if(!touches(field,size))break
    field=null
  }
  if(!field)throw Error('자동 정렬 범위를 벗어났습니다. 구도와 사진 순서를 확인하세요.')
  const step=2*extent/(size-1)
  // 윗면 사진이 빠졌거나 머리를 또렷이 찾지 못하면 윤곽 그대로 만든다.
  const mould=mouldHead(field,{size,extent},projected,head)
  const body=bodyFrame(field,{size,extent}),limbs=body&&measureArms(projected,body)
  if(limbs)uncover(field,{size,extent},projected,limbs,body)
  // 모양이 다른 사진을 맞춘 기체에서 본체와 떨어진 작은 조각은 덜 맞은 자리가 남긴 부스러기다.
  if(loose&&keepParts)keepParts=.02
  return {field,size,extent,step,carving,keepParts,projected,mould,limbs,views,alignment,order,message,lost,loose,issue,progress}
}
function surface({field,size,extent,step,carving,keepParts}){
  const raw=surfaceNets(field,{size,extent})
  if(!raw.indices.length)throw Error('윤곽이 일치하는 입체 영역이 없습니다. 배경과 촬영 순서를 확인하세요.')
  const clean=checkSurface(raw,step,carving,keepParts)
  // Edge collapses may leave a speck attached by only one vertex.
  const final=checkSurface(simplify(sharpen(clean.mesh,step),49500),step,carving,keepParts)
  const mesh=final.mesh,removedSpecks=clean.removed+final.removed,phantoms=clean.phantoms+final.phantoms
  if(!mesh.indices.length||mesh.indices.length>150000)throw Error('메시를 생성하지 못했습니다. 전경의 노이즈를 확인하세요.')
  return {mesh,removedSpecks,phantoms}
}
// 옆 사진에서 찾은 팔의 선을 사람에게 보여 주고, 확인한 선 밖의 살을 깎는다.
// 팔을 나누지 못하는 기체에는 묻지 않는다. 답이 없으면 윤곽대로 둔다.
export async function confirmArms(state,confirm){
  const {field,size,extent,projected,mould,limbs,progress}=state
  let packed,plan,lines
  try{
    progress?.('메시',.3)
    state.made=surface(state)
    const {positions,indices}=state.made.mesh
    packed=new Float32Array(indices.length*8)
    for(let i=0;i<indices.length;i++)for(let k=0;k<3;k++)packed[3*i+k]=positions[3*indices[i]+k]
    plan=fit(packed,mould??undefined,limbs?.arms)
    lines=propose(packed,plan,projected)
  }catch(error){console.warn('팔의 선을 찾지 못했습니다.',error);return}
  if(!lines.length)return
  const answer=await confirm(lines)
  if(!answer?.length)return
  const before=field.slice()
  const rig=trim(field,{size,extent},packed,plan,projected,answer)
  if(!rig)return
  state.made=null
  // 깎은 뒤에 비는 파츠가 생기면 깎기 전으로 되돌린다.
  try{
    state.made=surface(state)
    const {positions,indices}=state.made.mesh,next=new Float32Array(indices.length*8)
    for(let i=0;i<indices.length;i++)for(let k=0;k<3;k++)next[3*i+k]=positions[3*indices[i]+k]
    const left=new Set(fit(next,undefined,undefined,rig).labels)
    if([...new Set(plan.labels)].some(k=>!left.has(k)))throw Error('사라진 파츠가 있습니다.')
  }catch(error){
    console.warn('팔을 깎은 모양에서 관절을 찾지 못했습니다.',error)
    state.field=before;state.made=null
    return
  }
  state.rig=rig
}
export function finish(state){
  const {step,projected,mould,limbs,views,alignment,order,message,lost,loose,progress}=state
  let {issue}=state
  progress?.('메시',.5)
  const {mesh,removedSpecks,phantoms}=state.made??surface(state)
  progress?.('색상 투영',.75)
  const {geometry,texture,unknown}=paint(mesh,projected,step,true)
  const reports=diagnostics(geometry,projected)
  const scores=reports.map(({iou,precision,recall},i)=>{
    const {matrix,eye,params,error,confidence,mm}=projected[i]
    return {slot:projected[i].slot,iou,precision,recall,matrix,eye,params,error,confidence,mm}
  })
  const triangles=mesh.indices.length/3
  const warnings=[]
  const masks=views.map(v=>v?.audit??null)
  if(message)warnings.push(message)
  if(lost)warnings.push('9번 사진에만 찍힌 부분은 다른 사진과 맞지 않아 쓰지 않았습니다.')
  // 윗면은 잘못 찍은 것이 아니라 모양에 쓰지 않은 것이므로 다시 찍으라고 하지 않는다.
  const uneven=loose?'사진마다 모양이 조금 달라 9번을 빼고 서로 맞춰 만들었습니다. 이상하면 사진 순서를 확인하세요.':undefined
  if(uneven)warnings.push(uneven)
  if(alignment.excluded&&!(loose&&!issue&&alignment.excluded===9)){
    issue??=problem(alignment.excluded,'alignment')
    warnings.push(issue.message,caution(alignment.excluded))
  }
  if(removedSpecks)warnings.push('격자 3칸 이내의 분리 조각 '+removedSpecks+'개를 제거했습니다.')
  if(phantoms)warnings.push('윤곽이 겹치며 생긴 가짜 조각 '+phantoms+'개를 제거했습니다. 본체만으로 사진의 윤곽이 설명됩니다.')
  scores.forEach(({iou,error,slot})=>{
    const i=slot-1
    const audit=masks[i],reasons=alignment.checks[i].reasons
    if(audit?.flags.length){
      const action=audit.uncertain?'과도한 삭제 위험으로 자동 누끼 유지':audit.unresolved?'복구 불충분':'누끼 재검사'
      warnings.push((i+1)+'번 '+audit.flags.join(', ')+' · '+action)
    }
    if(reasons.length)warnings.push((i+1)+'번 '+reasons.join(', ')+' · 형상과 색상 계산에서 제외')
    if(iou<.85||error>.02*views[i].height)
      warnings.push((i+1)+'번 사진의 윤곽 차이가 큽니다. 촬영 각도와 배경 분리를 확인하세요.')
    if(!views[i].mm)warnings.push((i+1)+'번 사진에 환산 초점거리 정보가 없어 기본 화각을 사용했습니다.')
    if(views[i].grazed)warnings.push(problem(slot,'grazed').message)
  })
  const guess=views.find(v=>v?.guessed)
  if(guess)warnings.push('사진에 렌즈 정보가 없거나 맞지 않아 윤곽으로 화각을 추정했습니다. 35 mm 환산 '+Math.round(guess.mm)+' mm입니다.')
  if(unknown>.05)warnings.push('색상을 확인할 수 없는 표면이 5%를 넘습니다.')
  return {geometry,texture,views:projected,summary:{scores,triangles,unknown,warnings,masks,alignment,removedSpecks,phantoms,order,correction:message,uneven,issue,head:mould,arms:limbs?.arms,rig:state.rig},reports}
}

export async function prepareNine(files,{ort,weights,progress,detailed=false,skip}={}){
  if(files.length!==9)throw Error('같은 자세의 사진 9장이 필요합니다.')
  const decoded=[]
  for(const [i,file] of files.entries()){
    if(!file||skip?.slot===i+1){decoded.push(null);continue}
    try{decoded.push({...await decode(file),slot:i+1})}
    catch{decoded.push({error:true})}
  }
  const issues=inspectSet(decoded).filter(v=>v.slot!==skip?.slot)
  if(skip)issues.push(skip)
  const issue=exclusions(issues)
  const views=decoded.filter((v,i)=>issue?.slot!==i+1)
  if(!detailed&&issue)throw Object.assign(Error(issue.message),{issues:[issue]})
  // 독립 비율 맞춤의 입력 규약은 유지한다.
  const finish=info=>{
    if(!detailed)return {views,...info}
    const all=Array(9).fill(null)
    for(const view of views){
      const bad=foregroundIssue(view,view.slot)
      if(bad)issues.push(bad)
      view.grazed=bad?.code==='grazed'
      if(!bad||bad.warning)all[view.slot-1]=view
    }
    try{return {views:all,issue:exclusions(issues),...info}}
    catch(error){error.views=views.filter(v=>v.mask);throw error}
  }
  let reduced
  if(detailed)try{
    const start=performance.now(),{masks,engine,ask,close}=await segment(views,progress,true)
    views.forEach((v,i)=>v.mask=masks[i])
    return finish({ask,close,engine,cutting:Math.round((performance.now()-start)/1000)})
  }catch(error){
    if(error.issues)throw error
    // 추론이 특정 사진에서 중단되면 다른 사진의 마스크까지 포기하지 않는다.
    if(error.message==='전경을 찾지 못했습니다.'){
      for(const v of views){
        try{v.mask=(await segment([v])).masks[0]}
        catch{v.mask=null}
      }
      return finish({})
    }
    reduced='정밀 배경 분리 AI를 실행하지 못해 간이 방식으로 처리했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.'
    // 기기가 큰 모델을 실행하지 못하면 작은 모델로 계속한다.
    const loaded=await compact().catch(()=>null)
    ort=loaded?.ort;weights=loaded?.weights
  }
  let fallback
  try{
    if(!ort||!weights)throw Error('ONNX 모델 미제공')
    const scores=await saliency(views,ort,weights,x=>progress?.('누끼',x*.85))
    views.forEach((v,i)=>v.prob=scores[i])
  }catch(e){fallback='경량 모델을 쓰지 못해 색상과 경계로 분리했습니다. '+e.message}
  progress?.('누끼',.9)
  function recut(slots){
    const active=slots.filter(Boolean)
    const {masks,audits}=cutNine(active,!!slots[8])
    active.forEach((v,i)=>{v.mask=masks[i];v.audit=audits[i]})
  }
  recut(decoded.map((v,i)=>issue?.slot===i+1?null:v))
  const prepared=finish({fallback,reduced})
  if(detailed)prepared.recut=ordered=>{
    recut(ordered)
    for(const v of ordered)if(v){
      const bad=foregroundIssue(v,v.slot)
      if(bad&&!bad.warning)throw Object.assign(Error(bad.message),{issues:[bad]})
    }
    return ordered
  }
  else for(const v of views)delete v.prob
  return prepared
}

async function compact(){
  const ort=await import('./vendor/ort.wasm.min.mjs')
  ort.env.wasm.numThreads=1
  ort.env.wasm.wasmPaths=new URL('./vendor/',import.meta.url).href
  const response=await fetch(new URL('./vendor/u2netp.onnx',import.meta.url))
  if(!response.ok)throw Error('모델을 받지 못했습니다.')
  return {ort,weights:new Uint8Array(await response.arrayBuffer())}
}

export async function restoreNine(files,{progress,skip,head,confirm}={}){
  const {views,fallback,reduced,engine,cutting,issue,recut,ask,close}=await prepareNine(files,{progress,detailed:true,skip})
  let result,recovered=[],seconds
  // Keep the masks with the error so the host can show which photo to retake.
  try{
    let matched
    if(ask){
      const start=performance.now()
      const exclude=issue?issue.slot-1:-1
      matched=align(views,exclude,progress)
      // 되살리다 실패해도 처음 분리한 결과로 계속 만든다.
      try{
        const found=await recall(matched.views,matched.solved,{ask,progress:t=>progress?.('빠진 부품',t),
          exclude:matched.solved.indexOf(null)})
        matched={...matched,views:found.views,solved:found.solved}
        recovered=found.recovered
      }catch(error){console.warn('지워진 부품을 다시 확인하지 못했습니다.',error)}
      finally{await close()}
      seconds=Math.round((performance.now()-start)/1000)
    }
    const state=shape(views,{progress,issue,recut,matched,keepParts:true,head})
    if(confirm)await confirmArms(state,confirm)
    result=finish(state)
  }catch(error){
    if(reduced)error.message=reduced+' '+error.message
    error.views=views.filter(Boolean)
    throw error
  }
  if(fallback)result.summary.warnings.unshift(fallback)
  if(reduced)result.summary.warnings.unshift(reduced)
  if(engine)result.summary.cutout=engine()+' '+cutting+'초 · 빠진 부품 확인 '+seconds+'초'
  result.summary.recovered=recovered
  if(recovered.length)result.summary.warnings.push([...new Set(recovered.map(r=>r.slot))].sort().join('·')+
    '번 사진에서 배경으로 지워졌던 부품을 다른 사진과 비교해 되살렸습니다.')
  return result
}
