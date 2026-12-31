import {slots,place,reverse,overall,merge,blockers,compact} from './session.js'
import {receive} from './frame.js'

// 워커와 안쪽 화면의 주소에 붙은 v=2는 격리 헤더가 없던 때 저장된 응답을 피하기 위한 것이다.
// 옛 응답은 격리된 페이지에서 차단된다. 그 헤더를 바꾸면 이 번호도 올린다.
const $=id=>document.getElementById(id)
const text=(id,v)=>$(id).textContent=v
const labels={'모델':'배경 분리 AI 받는 중','누끼':'배경 분리 중','정렬':'촬영 위치 계산 중','정렬 검사':'촬영 위치 확인 중','재정렬':'촬영 위치 다시 맞추는 중',
  '윤곽 교차':'입체 형상 만드는 중','메시':'표면 다듬는 중','색상 투영':'사진 색 입히는 중'}
let photos=Array(9).fill(null),urls=Array(9).fill(''),target=-1
let worker,result,progress=0,battleData,rigged
const frames={}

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
function setPhotos(next,note=''){
  next.forEach((file,i)=>{
    if(file===photos[i])return
    if(urls[i])URL.revokeObjectURL(urls[i])
    urls[i]=file?URL.createObjectURL(file):''
  })
  photos=next
  buttons.forEach((button,i)=>{
    const caption=document.createElement('span')
    caption.textContent=(i+1)+' '+slots[i]
    button.replaceChildren(caption)
    button.classList.toggle('filled',!!photos[i])
    button.setAttribute('aria-label',(i+1)+'번 '+slots[i]+(photos[i]?' 사진 바꾸기':' 사진 넣기'))
    if(!urls[i])return
    const image=new Image()
    image.alt=''
    image.onerror=()=>{
      if(photos[i]!==next[i])return
      const left=photos.slice()
      left[i]=null
      setPhotos(left,(i+1)+'번 사진을 열 수 없습니다. JPEG로 저장한 사진을 넣으세요.')
    }
    image.src=urls[i]
    button.prepend(image)
  })
  const count=photos.filter(Boolean).length
  text('ready',count+' / 9장')
  text('note',note)
  $('start').disabled=count<9
  $('reverse').disabled=count<9
  $('clear').disabled=!count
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
function fail(message,images){
  stop()
  text('reason',message)
  $('attempt').hidden=!images
  $('failedMasks').replaceChildren(...(images||[]).map((image,i)=>card(image,(i+1)+' '+slots[i])))
  restorePanel('failed')
}
function start(){
  stop()
  close('review');close('battle')
  result=battleData=rigged=null
  progress=0
  $('progress').value=0
  text('stage','사진 읽는 중')
  restorePanel('running')
  $('toBattle').hidden=true
  const files=photos.slice()
  worker=new Worker(new URL('../auto9/worker.js?v=2',import.meta.url),{type:'module'})
  worker.onerror=e=>fail(e.message||'브라우저에서 복원 작업을 시작할 수 없습니다.')
  worker.onmessage=({data})=>{
    if(data.stage){
      progress=overall(progress,data.stage,data.fraction)
      $('progress').value=progress
      text('stage',(labels[data.stage]||data.stage)+' · '+Math.round(progress*100)+'%')
      return
    }
    if(data.error)return fail(data.error,data.images)
    stop()
    const {images,...rest}=data
    result={...rest,photos:images.map(({mask,width,height},i)=>({file:files[i],mask,width,height}))}
    showResult(images)
    prepareBattle()
  }
  worker.postMessage({files})
}
// 복원이 끝나면 관절을 자동으로 정해 바로 격납고로 간다. 고칠 때만 관절 검토를 연다.
function prepareBattle(){
  const source=result
  text('stage','관절 연결하는 중 · 99%')
  restorePanel('running')
  const run=worker=new Worker(new URL('../artic/worker.js?v=2',import.meta.url),{type:'module'})
  const giveUp=message=>{
    if(worker!==run)return
    stop()
    text('battleNote',message)
    restorePanel('done')
  }
  run.onerror=e=>giveUp(e.message||'관절을 연결하지 못했습니다.')
  run.onmessage=({data})=>{
    if(worker!==run||result!==source)return
    if(data.error)return giveUp(data.error)
    const {missing,stride}=blockers(data.rig,data.labels)
    if(missing.length||stride)return giveUp('관절을 자동으로 정하지 못했습니다. 관절 검토에서 고쳐 주세요.')
    stop()
    rigged={...compact(data.rig,data.labels),packed:data.packed,texture:data.texture}
    $('toBattle').hidden=false
    text('battleNote','')
    restorePanel('done')
    fight(rigged)
  }
  run.postMessage(result)
}
function fight(data){
  battleData=data
  open('battle','../play/index.html?flow&v=2','드론 요격전')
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
  const {scores,triangles,warnings,alignment}=result.summary
  $('masks').replaceChildren(...images.map((image,i)=>{
    const excluded=alignment.excluded===i+1
    return card(image,(i+1)+' '+slots[i]+' · '+(excluded?'제외됨':'일치 '+Math.round(scores[i].iou*100)+'%'),
      excluded||scores[i].iou<.85)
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
receive(()=>frames.battle?.contentWindow,type=>{
  if(type==='ready'){
    frames.battle.contentWindow.postMessage({flow:'battle',data:battleData},location.origin)
    battleData=null
    frames.battle.contentWindow.focus()
  }
  if(type==='back'){
    // Release the combat WebGL context before the review screen resumes.
    close('battle')
    if(frames.review)step('review')
    else restorePanel('done')
  }
})
window.addEventListener('beforeunload',e=>{
  if(worker||result)e.preventDefault()
})
setPhotos(photos)
step('photos')
