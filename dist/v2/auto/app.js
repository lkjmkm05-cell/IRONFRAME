import {loadout} from '../equipment/state.js'
import {inspections,originals,baseBattle} from './session.js'
import {inspectSet,exclusions,caution,problem} from './checks.js'
import {reorder} from '../auto9/order.js'
import {slots,place,reverse,overall,merge,blockers,compact} from './session.js'
import {receive} from './frame.js'

// 워커와 안쪽 화면의 주소에 붙은 v=2는 격리 헤더가 없던 때 저장된 응답을 피하기 위한 것이다.
// 옛 응답은 격리된 페이지에서 차단된다. 그 헤더를 바꾸면 이 번호도 올린다.
const $=id=>document.getElementById(id)
const text=(id,v)=>$(id).textContent=v
const labels={'빠진 부품':'지워진 부품 확인 중','순서 검사':'사진 순서 비교 중','모델':'배경 분리 AI 받는 중','누끼':'배경 분리 중','정렬':'촬영 위치 계산 중','정렬 검사':'촬영 위치 확인 중','재정렬':'촬영 위치 다시 맞추는 중',
  '윤곽 교차':'입체 형상 만드는 중','메시':'표면 다듬는 중','색상 투영':'사진 색 입히는 중'}
let photos=Array(9).fill(null),urls=Array(9).fill(''),target=-1
let worker,result,progress=0,battleData,rigged
const frames={},checks=inspections(),equipment=loadout()
let entries=[],inspector,unavailable=false,diagnosis=[],returnTo

function step(name){
  document.body.dataset.step=name
  for(const id of ['photos','restore'])$(id).hidden=id!==name
  $('previous').hidden=!result
  $('stageHost').hidden=name!=='review'&&name!=='battle'
  // A hidden frame stops animating, which keeps joint edits alive during combat.
  for(const [key,frame] of Object.entries(frames))frame.hidden=key!==name
  for(const li of $('steps').children){
    if(li.dataset.for===name)li.setAttribute('aria-current','step')
    else li.removeAttribute('aria-current')
  }
  scrollTo(0,0)
}
function close(name){
  frames[name]?.remove()
  delete frames[name]
}
function open(name,src,title){
  close(name)
  const frame=document.createElement('iframe')
  frame.title=title
  frame.allow='fullscreen'
  frame.src=src
  frames[name]=frame
  $('stageHost').append(frame)
  step(name)
}

const buttons=slots.map((name,i)=>{
  const button=document.createElement('button')
  button.onclick=()=>{target=i;$('single').click()}
  $('slots').append(button)
  return button
})
slots.forEach((name,i)=>$('gap').add(new Option((i+1)+'번 '+name,i)))
$('gap').onchange=()=>{
  const next=photos.filter(Boolean)
  next.splice(Number($('gap').value),0,null)
  setPhotos(next)
}
function pending(){
  return entries.some(e=>e?.info.pending)
}
function refresh(){
  const count=photos.filter(Boolean).length
  $('empty-slot').hidden=count!==8
  if(count===8)$('gap').value=photos.indexOf(null)
  const issues=inspectSet(entries.map(e=>e?.info)).filter(v=>v.code!=='empty'||count>=8)
  const alerts=[...issues,...diagnosis]
  buttons.forEach((button,i)=>{
    const entry=entries[i],badge=alerts.find(v=>v.slot===i+1)
    const caption=document.createElement('span')
    caption.textContent=(i+1)+' '+slots[i]
    button.replaceChildren(caption)
    button.classList.toggle('filled',!!entry)
    button.classList.toggle('bad',!!badge)
    button.setAttribute('aria-label',caption.textContent+(entry?' 사진 바꾸기':' 사진 넣기')+(badge?' · '+badge.label:''))
    if(entry?.info.preview){
      if(!urls[i])urls[i]=URL.createObjectURL(entry.info.preview)
      const image=new Image()
      image.alt=''
      image.src=urls[i]
      button.prepend(image)
    }
    if(badge||entry?.info.pending){
      const mark=document.createElement('b')
      mark.textContent=badge?.label||'검사 중'
      button.append(mark)
    }
  })
  const notes=[...new Set(alerts.map(a=>a.message))]
  if(unavailable)notes.push('미리 검사를 실행하지 못했습니다. 복원할 때 사진을 다시 읽습니다.')
  if(count>=8&&!pending()){
    try{
      const issue=exclusions(issues)
      if(issue)notes.push(caution(issue.slot))
    }catch{notes.push('두 칸 이상을 확인해야 합니다. 표시된 사진을 바꾸세요.')}
  }
  text('advice',notes.join('\n'))
  text('ready',count+' / 9장')
  $('start').disabled=count<8||pending()
  $('reverse').disabled=count<8
  $('clear').disabled=!count
}
function setPhotos(next,note=''){
  stop()
  equipment.reset()
  result=rigged=null
  close('review')
  diagnosis=[]
  urls.forEach(url=>{if(url)URL.revokeObjectURL(url)})
  urls.fill('')
  photos=next
  entries=checks.set(next)
  text('note',note)
  step('photos')
  refresh()
  // 큐에서 사라진 파일은 디코딩을 시작하지 않는다.
  inspectNext()
}
function inspectionFailed(){
  unavailable=true
  inspector?.terminate()
  inspector=null
  for(const e of entries)if(e?.info.pending)e.info={unchecked:true}
  refresh()
}
function inspectNext(){
  if(unavailable)return inspectionFailed()
  const entry=entries.find(e=>e?.info.pending)
  if(!entry||inspector?.busy)return
  try{
    if(!inspector){
      inspector=new Worker(new URL('./inspect.js?v=2',import.meta.url),{type:'module'})
      inspector.onmessage=({data})=>{
        inspector.busy=false
        if(checks.accept(data))refresh()
        inspectNext()
      }
      inspector.onerror=inspector.onmessageerror=inspectionFailed
    }
    inspector.busy=true
    inspector.postMessage({id:entry.id,file:entry.file})
  }catch{inspectionFailed()}
}
function add(input,at){
  const {photos:next,ignored}=place(photos,input.files,at)
  input.value=''
  setPhotos(next,ignored?'9장까지만 사용합니다. '+ignored+'장은 넣지 않았습니다.':'')
}
$('batch').onchange=e=>add(e.target,-1)
$('single').onchange=e=>add(e.target,target)
$('reverse').onclick=()=>setPhotos(reverse(photos),'2번부터 8번까지 순서를 뒤집었습니다.')
$('clear').onclick=()=>setPhotos(Array(9).fill(null))

function restorePanel(name){
  for(const id of ['running','failed','done'])$(id).hidden=id!==name
  step('restore')
}
function stop(){
  worker?.terminate()
  worker=null
}
function fail(message,images,issues=[],numbers=[]){
  diagnosis=issues.length?issues:numbers.map(i=>problem(i+1,'alignment'))
  refresh()
  $('replace').replaceChildren(...diagnosis.map(({slot})=>{
    const b=document.createElement('button')
    b.textContent=slot+'번 바꾸기'
    b.onclick=()=>buttons[slot-1].click()
    return b
  }))
  if(numbers.length)message+=' '+diagnosis.map(v=>v.message).join(' ')
  else if(!issues.length&&images)message+=' 촬영 순서와 배경을 확인하고 기체 전체가 보이도록 다시 찍으세요.'
  stop()
  text('reason',message)
  $('attempt').hidden=!images
  $('failedMasks').replaceChildren(...(images||[]).map((image,i)=>card(image,image.slot+' '+slots[image.slot-1])))
  restorePanel('failed')
}
function start(){
  stop()
  close('review');close('battle')
  result=battleData=rigged=null
  diagnosis=[]
  refresh()
  progress=0
  $('progress').value=0
  text('stage','사진 읽는 중')
  restorePanel('running')
  $('toGear').hidden=$('toBattle').hidden=true
  const files=photos.slice()
  let skip
  try{skip=exclusions(inspectSet(entries.map(e=>e?.info)))}
  catch(e){return fail(e.message,null,e.issues)}
  try{
    worker=new Worker(new URL('../auto9/worker.js?v=2',import.meta.url),{type:'module'})
  }catch{return fail('복원 작업을 시작할 수 없습니다. 브라우저를 다시 여세요.')}
  const run=worker
  run.onerror=run.onmessageerror=()=>{if(worker===run)fail('복원 작업이 중단되었습니다. 다른 앱을 닫고 다시 시도하세요.')}
  run.onmessage=({data})=>{
    if(worker!==run)return
    if(data.stage){
      progress=overall(progress,data.stage,data.fraction)
      $('progress').value=progress
      text('stage',(labels[data.stage]||data.stage)+' · '+Math.round(progress*100)+'%')
      return
    }
    if(data.error)return fail(data.error,data.images,data.issues,data.numbers)
    stop()
    const {images,...rest}=data
    const {order,correction,issue}=rest.summary
    if(correction)setPhotos(reorder(files,order),correction)
    diagnosis=issue?[issue]:[]
    refresh()
    result={...rest,photos:originals(photos,images)}
    showResult(images)
    prepareBattle()
  }
  try{run.postMessage({files,skip})}catch{fail('사진을 복원 작업에 전달하지 못했습니다.')}
}
// 복원이 끝나면 관절을 자동으로 정해 바로 격납고로 간다. 고칠 때만 관절 검토를 연다.
function prepareBattle(){
  const source=result
  text('stage','관절 연결하는 중 · 99%')
  restorePanel('running')
  let run=null
  const giveUp=message=>{
    if(worker!==run)return
    stop()
    text('battleNote',message)
    restorePanel('done')
  }
  try{run=worker=new Worker(new URL('../artic/worker.js?v=2',import.meta.url),{type:'module'})}
  catch{return giveUp('관절 작업을 시작하지 못했습니다. 다른 앱을 닫고 다시 시도하세요.')}
  run.onerror=run.onmessageerror=()=>giveUp('관절을 연결하지 못했습니다. 사진에서 팔과 다리가 떨어져 보이는지 확인하세요.')
  run.onmessage=({data})=>{
    if(worker!==run||result!==source)return
    if(data.error)return giveUp(data.error+' 관절 검토에서 위치를 고치거나 팔과 다리가 떨어져 보이도록 다시 찍으세요.')
    const {missing,stride}=blockers(data.rig,data.labels)
    if(missing.length||stride)return giveUp('관절을 자동으로 정하지 못했습니다. 관절 검토에서 고쳐 주세요.')
    stop()
    rigged={...compact(data.rig,data.labels),packed:data.packed,texture:data.texture,angles:data.angles}
    $('toGear').hidden=$('toBattle').hidden=false
    text('battleNote','')
    restorePanel('done')
    fight(rigged)
  }
  try{run.postMessage(result)}catch{giveUp('관절 작업에 사진을 전달하지 못했습니다.')}
}
function fight(data,editEquipment=false){
  returnTo=data.back
  battleData=data.base?data:{...data,notice:$('outcome').textContent,equipment:equipment.snapshot(),editEquipment}
  open('battle','../play/index.html?flow&v=2','드론 요격전')
}
for(const button of document.querySelectorAll('[data-base]'))button.onclick=()=>{
  const running=!!worker
  stop()
  if(running&&result)restorePanel('done')
  fight(baseBattle(running&&!result?'photos':document.body.dataset.step))
}
function preview({rgba,width,height,mask}){
  const full=document.createElement('canvas'),small=document.createElement('canvas')
  full.width=width;full.height=height
  const pixels=new ImageData(new Uint8ClampedArray(rgba),width,height),p=pixels.data
  for(let i=0;i<mask.length;i++){
    const j=4*i
    if(mask[i]){p[j]*=.72;p[j+1]=p[j+1]*.72+65;p[j+2]=p[j+2]*.72+45}
    else for(let k=0;k<3;k++)p[j+k]*=.32
  }
  full.getContext('2d').putImageData(pixels,0,0)
  small.width=360;small.height=Math.round(360*height/width)
  small.getContext('2d').drawImage(full,0,0,small.width,small.height)
  return small
}
function card(image,label,bad=false){
  const figure=document.createElement('figure'),caption=document.createElement('figcaption')
  figure.classList.toggle('bad',bad)
  caption.textContent=label
  figure.append(preview(image),caption)
  return figure
}
function showResult(images){
  const {scores,triangles,warnings,issue,correction}=result.summary
  text('outcome',[correction,issue?.message,issue&&caution(issue.slot)].filter(Boolean).join(' '))
  text('battleNote','')
  $('masks').replaceChildren(...images.map((image,i)=>{
    return card(image,image.slot+' '+slots[image.slot-1]+' · 일치 '+Math.round(scores[i].iou*100)+'%',scores[i].iou<.85)
  }))
  text('figures','표면 '+triangles.toLocaleString()+'면 · '+Math.round(result.summary.elapsed/1000)+'초 걸림'+
    (result.summary.cutout?' (배경 분리 '+result.summary.cutout+')':''))
  $('warnings').replaceChildren(...merge(warnings).map(message=>{
    const li=document.createElement('li')
    li.textContent=message
    return li
  }))
  restorePanel('done')
}
$('start').onclick=start
$('cancel').onclick=()=>{stop();step('photos')}
$('fix').onclick=$('retake').onclick=()=>step('photos')
$('previous').onclick=()=>restorePanel('done')
$('toGear').onclick=()=>fight(rigged,true)
$('toBattle').onclick=()=>fight(rigged)
$('toReview').onclick=()=>{
  if(frames.review)step('review')
  else open('review','../artic/review.html?flow&v=2','관절 검토')
}

receive(()=>frames.review?.contentWindow,(type,data)=>{
  // Copy instead of transferring, so a failed review can be opened again.
  if(type==='ready')frames.review.contentWindow.postMessage({flow:'review',data:result},location.origin)
  if(type==='back')step('restore')
  if(type==='battle')fight(data)
})
receive(()=>frames.battle?.contentWindow,(type,data)=>{
  if(type==='equipment'&&result)equipment.update(data)
  if(type==='ready'){
    frames.battle.contentWindow.postMessage({flow:'battle',data:battleData},location.origin)
    battleData=null
    frames.battle.contentWindow.focus()
  }
  if(type==='back'){
    // Release the combat WebGL context before the review screen resumes.
    close('battle')
    if(returnTo)step(returnTo)
    else if(frames.review)step('review')
    else restorePanel('done')
  }
})
window.addEventListener('beforeunload',e=>{
  if(worker||result)e.preventDefault()
})
setPhotos(photos)
step('photos')
