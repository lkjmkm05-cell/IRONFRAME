import {loadout} from '../equipment/state.js'
import {inspections,originals,baseBattle} from './session.js'
import {inspectSet,exclusions,caution,problem} from './checks.js'
import {reorder} from '../auto9/order.js'
import {slots,place,reverse,overall,merge,blockers,compact,bodyNote} from './session.js'
import {bodyAngles,rearAngles,angle} from './angles.js'
import {recolour} from './recolour.js'
import {rearSlots,placeRear,rearOverall,rearInput} from './session.js'
import {rebuildHead} from '../back/run.js'
import {receive} from './frame.js'
import {hangar,settle} from './hangar.js'
import {askArms} from './arms.js'

// 워커와 안쪽 화면의 주소에 붙은 v=2는 격리 헤더가 없던 때 저장된 응답을 피하기 위한 것이다.
// 옛 응답은 격리된 페이지에서 차단된다. 그 헤더를 바꾸면 이 번호도 올린다.
const $=id=>document.getElementById(id)
const text=(id,v)=>$(id).textContent=v
const labels={'빠진 부품':'지워진 부품 확인 중','순서 검사':'사진 순서 비교 중','모델':'배경 분리 AI 받는 중','누끼':'배경 분리 중','정렬':'촬영 위치 계산 중','정렬 검사':'촬영 위치 확인 중','재정렬':'촬영 위치 다시 맞추는 중','맞춤':'서로 다른 사진 모양 맞추는 중',
  '윤곽 교차':'입체 형상 만드는 중','메시':'표면 다듬는 중','색상 투영':'사진 색 입히는 중'}
let photos=Array(9).fill(null),urls=Array(9).fill(''),target=-1
// 얼굴을 가까이서 찍은 사진. 없어도 된다.
let face=null,faceUrl=''
// 머리를 뒤쪽에서 가까이 찍은 사진 네 장. 모두 있을 때만 쓴다.
let rear=Array(4).fill(null),rearUrls=[],rearAt=-1,rearRun=null
let asking=null // 팔 선을 묻는 화면
let worker,result,progress=0,battleData,rigged
const frames={},checks=inspections(),equipment=loadout()
const garage=hangar()
// made는 지금 사진으로 만든 로봇, active는 전투 화면에 나온 로봇의 저장 번호와 무장이다.
// subject는 관절을 고치는 로봇이다. card가 있으면 내 로봇에서 연 저장본이다.
let made=null,active=null,subject=null
let entries=[],inspector,unavailable=false,diagnosis=[],returnTo

function step(name){
  document.body.dataset.step=name
  for(const id of ['photos','restore'])$(id).hidden=id!==name
  $('previous').hidden=!result
  $('stageHost').hidden=!['ask','review','battle'].includes(name)
  // A hidden frame stops animating, which keeps joint edits alive during combat.
  for(const [key,frame] of Object.entries(frames))frame.hidden=key!==name
  for(const li of $('steps').children){
    if(li.dataset.for===(name==='ask'?'review':name))li.setAttribute('aria-current','step')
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
    if(!entry)button.append(angle(bodyAngles[i]))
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
  $('clear').disabled=!count&&!face&&!rear.some(Boolean)
}
function setPhotos(next,note=''){
  stop()
  equipment.reset()
  result=rigged=made=null
  text('kept','')
  close('review');close('ask')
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
$('clear').onclick=()=>{setFace(null);setRear(Array(4).fill(null));setPhotos(Array(9).fill(null))}
// 얼굴 사진을 바꾸면 만들어 둔 결과는 옛 얼굴이므로 다른 사진을 바꿀 때처럼 비운다.
function setFace(file){
  if(faceUrl)URL.revokeObjectURL(faceUrl)
  face=file;faceUrl=''
  const slot=$('faceSlot'),caption=slot.querySelector('span')
  slot.querySelector('img')?.remove()
  slot.classList.toggle('filled',!!file)
  caption.textContent=file?'얼굴 사진 바꾸기':'얼굴 사진 넣기'
  $('faceClear').hidden=!file
  if(!file)return
  const image=new Image()
  image.alt='';image.src=faceUrl=URL.createObjectURL(file)
  slot.prepend(image)
}
$('face').onchange=e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(file){setFace(file);setPhotos(photos)}
}
$('faceClear').onclick=()=>{setFace(null);setPhotos(photos)}

const rearButtons=rearSlots.map((name,i)=>{
  const button=document.createElement('button')
  button.onclick=()=>{rearAt=i;$('rearSingle').click()}
  $('rearSlots').append(button)
  return button
})
function setRear(next){
  for(const url of rearUrls)if(url)URL.revokeObjectURL(url)
  rear=next
  rearUrls=rear.map(file=>file?URL.createObjectURL(file):'')
  rearButtons.forEach((button,i)=>{
    const caption=document.createElement('span')
    caption.textContent=rearSlots[i]
    button.replaceChildren(caption)
    button.classList.toggle('filled',!!rear[i])
    button.setAttribute('aria-label','머리 뒤쪽 '+rearSlots[i]+(rear[i]?' 사진 바꾸기':' 사진 넣기'))
    if(!rear[i])return button.append(angle(rearAngles[i]))
    const image=new Image()
    image.alt='';image.src=rearUrls[i]
    button.prepend(image)
  })
  const count=rear.filter(Boolean).length
  $('rearClear').hidden=!count
  text('rearNote',count&&count<4?(4-count)+'장을 더 넣어야 씁니다. 네 장이 아니면 뒤쪽 사진 없이 만듭니다.':'')
}
for(const [id,at] of [['rearBatch',()=>-1],['rearSingle',()=>rearAt]])$(id).onchange=e=>{
  const files=[...e.target.files]
  e.target.value=''
  if(files.length){setRear(placeRear(rear,files,at()));setPhotos(photos)}
}
$('rearClear').onclick=()=>{setRear(Array(4).fill(null));setPhotos(photos)}
setRear(rear)

function restorePanel(name){
  for(const id of ['running','arms','failed','done'])$(id).hidden=id!==name
  step('restore')
}
function stop(){
  asking?.stop()
  asking=null
  worker?.terminate()
  worker=null
  rearRun?.stop()
  rearRun=null
  $('rearSkip').hidden=true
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
  close('review');close('ask');close('battle')
  result=battleData=rigged=made=null
  text('kept','')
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
    if(data.arms){
      restorePanel('arms')
      asking=askArms(data.arms)
      asking.done.then(lines=>{
        if(worker!==run||!lines)return
        asking=null
        text('stage','팔 모양 다듬는 중 · '+Math.round(progress*100)+'%')
        restorePanel('running')
        run.postMessage({lines})
      })
      return
    }
    if(data.error)return fail(data.error,data.images,data.issues,data.numbers)
    stop()
    const {images,...rest}=data
    const {order,correction,issue}=rest.summary
    if(correction)setPhotos(reorder(files,order),correction)
    diagnosis=issue?[issue]:[]
    refresh()
    result={...rest,photos:originals(photos,images),face,rear:rear.every(Boolean)?rear.slice():null}
    const used=rest.summary.head?.kind
    text('headNote',used?'이번 로봇에는 '+(used==='long'?'긴':'둥근')+' 머리 틀을 썼습니다. 어색하면 바꿔서 다시 만드세요.':'이번 로봇은 틀 없이 사진 윤곽대로 만들었습니다.')
    showResult(images)
    prepareBattle(portrait(images[0]))
  }
  try{run.postMessage({files,skip,head:$('headShape').value})}catch{fail('사진을 복원 작업에 전달하지 못했습니다.')}
}
// 복원이 끝나면 관절을 자동으로 정해 바로 격납고로 간다. 고칠 때만 관절 검토를 연다.
function prepareBattle(thumb){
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
  run.onmessage=async({data})=>{
    if(worker!==run||result!==source)return
    if(data.error)return giveUp(data.error+' 관절 검토에서 위치를 고치거나 팔과 다리가 떨어져 보이도록 다시 찍으세요.')
    const {missing,stride}=blockers(data.rig,data.labels)
    if(missing.length||stride)return giveUp('관절을 자동으로 정하지 못했습니다. 관절 검토에서 고쳐 주세요.')
    stop()
    rigged={...compact(data.rig,data.labels),packed:data.packed,texture:data.texture,angles:data.angles}
    $('toGear').hidden=$('toBattle').hidden=false
    text('battleNote','')
    const shape=bodyNote(data.rig)
    if(shape)text('outcome',[$('outcome').textContent,shape].filter(Boolean).join(' '))
    // 얼굴 사진은 맞지 않아도 로봇을 만드는 데 지장이 없다.
    if(source.face&&!(data.face>0))text('outcome',[$('outcome').textContent,unmatched].filter(Boolean).join(' '))
    await keep(thumb)
    if(result!==source)return
    if(source.rear)await addRear(source)
    if(result!==source)return
    restorePanel('done')
    // 의심스러운 관절이 있을 때만 몇 곳을 묻고, 없으면 바로 전투로 간다.
    if(data.doubts.length)correct({data:rigged,questions:true})
    else fight(rigged)
  }
  try{run.postMessage(result)}catch{giveUp('관절 작업에 사진을 전달하지 못했습니다.')}
}
// 로봇을 먼저 저장한 뒤에 뒷머리를 만든다. 도중에 멈추거나 화면이 닫혀도 로봇은 남는다.
async function addRear(source){
  const body=rigged
  progress=0
  $('progress').value=0
  const show=f=>{$('progress').value=progress=f;text('stage','뒷머리 만드는 중 · '+Math.round(f*100)+'%')}
  show(0)
  restorePanel('running')
  let note='',run
  try{
    const input=rearInput(body,source,source.rear)
    run=rearRun=rebuildHead(input,(stage,f)=>{if(rearRun===run)show(rearOverall(progress,stage,f))})
    const halted=new Promise(ok=>{$('rearSkip').onclick=()=>ok(null)})
    $('rearSkip').hidden=false
    const done=await Promise.race([run.done,halted])
    if(result!==source||rearRun!==run)return
    if(done?.shots){
      show(rearOverall(progress,'색'))
      run=rearRun=recolour(source,done.shots)
      const painted=await Promise.race([run.done,halted])
      if(result!==source||rearRun!==run)return
      if(painted)rigged={...body,...painted}
    }else if(done)rigged={...body,rear:done.made}
    if(rigged!==body){
      if(made)store(garage.body(made,rigged))
    }
  }catch(error){
    console.warn('뒷머리를 만들지 못했습니다.',error.code??error.message)
    note=error.unfit?rearTrouble[error.code]??rearTrouble.score:'뒷머리를 만들다가 멈춰 몸 사진의 머리를 그대로 썼습니다.'
  }finally{
    if(rearRun===run){run?.stop();rearRun=null;$('rearSkip').hidden=true}
  }
  if(note&&result===source)text('outcome',[$('outcome').textContent,note].filter(Boolean).join(' '))
}
const rearTrouble={
  open:'뒤쪽 사진 가운데 열 수 없는 것이 있어 쓰지 않았습니다.',
  aspect:'뒤쪽 사진 네 장의 화면 비율이 서로 달라 쓰지 않았습니다.',
  small:'뒤쪽 사진이 너무 작아 쓰지 않았습니다.',
  link:'뒤쪽 사진 네 장이 서로 이어지지 않아 쓰지 않았습니다. 각도를 조금씩만 바꿔 다시 찍어 보세요.',
  angles:'뒤쪽 사진 네 장의 각도가 맞지 않아 쓰지 않았습니다. 촬영 방법을 보고 다시 찍어 보세요.',
  body:'몸의 뒤쪽 사진이 모자라 뒷머리를 붙이지 못했습니다.',
  place:'뒤쪽 사진의 머리가 9장에 나온 머리와 이어지지 않아 쓰지 않았습니다. 같은 로봇인지, 9장을 찍은 자세 그대로인지 확인해 보세요.',
  score:'뒤쪽 사진으로 만든 머리가 로봇과 맞지 않아 쓰지 않았습니다. 9장을 찍은 자세 그대로 다시 찍어 보세요.'
}
const unmatched='얼굴 사진이 1번 사진과 맞지 않아 쓰지 않았습니다. 같은 자세와 같은 방향에서 다시 찍어 보세요.'
// 저장이 안 되거나 오래 걸려도 전투는 시작한다.
async function keep(thumb){
  const body=rigged,source=result
  const saving=(async()=>garage.add(body,await thumb,equipment.snapshot()))()
  const late=new Promise(ok=>setTimeout(ok,4000))
  const saved=saving.then(id=>{
    if(result!==source)return
    made=id
    if(active?.kit===equipment)active.id=id
    // 저장하는 사이에 붙인 무기나 고친 관절도 넣는다.
    if(Object.keys(equipment.snapshot()).length)gear.push(id,equipment.snapshot())
    if(rigged!==body)store(garage.body(id,rigged))
    text('kept','이 기기에 저장했습니다. 다음에는 사진 없이 첫 화면의 내 로봇에서 시작할 수 있습니다.')
    navigator.storage?.persist?.().catch(()=>{})
    list()
  }).catch(e=>{
    if(result===source)text('kept',trouble(e))
  })
  await Promise.race([saved,late])
}
const trouble=e=>e?.name==='QuotaExceededError'?'저장 공간이 부족해 저장하지 못했습니다. 첫 화면의 내 로봇에서 쓰지 않는 로봇을 지우세요.'
  :'로봇을 저장하지 못했습니다. 이 화면을 닫으면 사라집니다.'
function store(saving){
  saving.catch(e=>{text('kept',trouble(e));text('mine-note','바꾼 내용을 저장하지 못했습니다.')})
}
const gear=settle((id,slots)=>store(garage.gear(id,slots).then(list)))
// 정면 사진에서 로봇만 오려 목록에 쓴다.
async function portrait(image){
  try{
    const {rgba,width,height,mask}=image,pixels=new Uint8ClampedArray(rgba)
    let l=width,r=0,t=height,b=0
    for(let i=0;i<mask.length;i++){
      if(!mask[i]){pixels[4*i+3]=0;continue}
      const x=i%width,y=Math.floor(i/width)
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
    }
    const full=document.createElement('canvas'),small=document.createElement('canvas'),w=r-l+1,h=b-t+1,k=Math.min(1,320/Math.max(w,h))
    full.width=width;full.height=height
    full.getContext('2d').putImageData(new ImageData(pixels,width,height),0,0)
    small.width=Math.max(1,Math.round(w*k));small.height=Math.max(1,Math.round(h*k))
    small.getContext('2d').drawImage(full,l,t,w,h,0,0,small.width,small.height)
    return await new Promise(ok=>small.toBlob(ok,'image/png'))
  }catch{return null}
}
const names={blade:'칼',gun:'총',shield:'방패'}
let pictures=[]
async function list(){
  let cards=[]
  try{cards=await garage.list()}catch{}
  pictures.forEach(url=>URL.revokeObjectURL(url))
  pictures=[]
  $('mine').hidden=!cards.length
  $('robots').replaceChildren(...cards.map(robot))
}
function robot(card){
  const box=document.createElement('article'),image=new Image(),name=document.createElement('input'),info=document.createElement('small')
  const button=(label,press)=>{
    const b=document.createElement('button')
    b.textContent=label;b.onclick=()=>press(b)
    b.setAttribute('aria-label',card.name+' '+label)
    return b
  }
  image.alt=''
  if(card.thumb){pictures.push(image.src=URL.createObjectURL(card.thumb))}
  name.value=card.name;name.maxLength=16;name.setAttribute('aria-label','로봇 이름')
  name.onkeydown=e=>{if(e.key==='Enter')name.blur()}
  name.onchange=()=>{
    const next=name.value.trim()
    if(!next)name.value=card.name
    else store(garage.rename(card.id,next).then(list))
  }
  const date=new Date(card.made)
  info.textContent=[(date.getMonth()+1)+'월 '+date.getDate()+'일',...card.gear.map(k=>names[k])].join(' · ')
  const go=button('대전',()=>{location.href='../duel/?robot='+card.id})
  go.className='main'
  const row=document.createElement('div')
  row.className='row'
  row.append(go,button('드론전',()=>launch(card)),button('무기',()=>launch(card,true)),button('관절',()=>mend(card)),button('지우기',b=>{
    if(b.dataset.sure)return erase(card)
    b.dataset.sure='1';b.textContent='정말 지우기'
    b.setAttribute('aria-label',card.name+' 정말 지우기. 되돌릴 수 없습니다')
    b.onblur=()=>{delete b.dataset.sure;b.textContent='지우기';b.setAttribute('aria-label',card.name+' 지우기')}
  }))
  box.append(image,name,info,row)
  return box
}
async function erase(card){
  try{
    await garage.remove(card.id)
    if(made===card.id){made=null;text('kept','저장한 로봇을 지웠습니다. 이 화면을 닫으면 사라집니다.')}
    text('mine-note','')
  }catch{text('mine-note','지우지 못했습니다. 다시 시도하세요.')}
  list()
}
const arena=()=>open('battle','../play/index.html?flow&v=2','드론 요격전')
async function load(card,use){
  text('mine-note','로봇을 불러오는 중입니다.')
  for(const b of $('robots').querySelectorAll('button'))b.disabled=true
  try{
    const saved=await garage.open(card.id)
    text('mine-note','')
    // 불러오는 사이에 다른 단계로 넘어갔으면 열지 않는다.
    if(document.body.dataset.step==='photos')use(saved)
  }catch(e){text('mine-note',e.message||'로봇을 불러오지 못했습니다.')}
  list()
}
const launch=(card,editEquipment=false)=>load(card,({body,slots})=>{
  const kit=loadout()
  for(const [slot,item] of Object.entries(slots))kit.update({slot,item})
  active={id:card.id,kit}
  returnTo='photos'
  battleData={...body,saved:card.name,equipment:kit.snapshot(),editEquipment}
  arena()
})
const mend=card=>load(card,({body})=>correct({data:body,card}))
// 점을 눌러 고치는 간단한 화면이다. 칠하기와 깊이까지 고치려면 그 안에서 관절 검토로 간다.
function correct(next){
  subject=next
  close('review')
  open('ask','../artic/ask.html?flow&v=2','관절 확인')
}
function inspect(){
  open('review','../artic/review.html?flow&v=2','관절 검토')
}
// 저장한 로봇은 고친 뒤 목록으로, 방금 만든 로봇은 전투로 간다.
async function corrected(data){
  const {card}=subject
  if(card){
    close('ask');close('review')
    subject=null
    step('photos')
    try{
      const kept=await garage.body(card.id,data)
      text('mine-note',kept?card.name+'의 관절을 고쳐 저장했습니다.':'지운 로봇이라 저장하지 않았습니다.')
    }catch(e){text('mine-note',e?.name==='QuotaExceededError'?trouble(e):'고친 관절을 저장하지 못했습니다.')}
    return
  }
  subject.data=rigged=data
  if(made)store(garage.body(made,data))
  $('toGear').hidden=$('toBattle').hidden=false
  close('ask')
  fight(data)
}
function leave(){
  const saved=subject?.card
  close('ask');close('review')
  step(saved?'photos':'restore')
}
function fight(data,editEquipment=false){
  returnTo=data.back
  active=data.base?null:{id:made,kit:equipment}
  battleData=data.base?data:{...data,notice:[$('outcome').textContent,made?'':$('kept').textContent].filter(Boolean).join(' '),equipment:equipment.snapshot(),editEquipment}
  arena()
}
for(const button of document.querySelectorAll('[data-base]'))button.onclick=()=>{
  const running=!!worker||!!rearRun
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
  const {scores,triangles,warnings,issue,correction,uneven}=result.summary
  text('outcome',[correction,uneven,issue?.message,issue&&caution(issue.slot)].filter(Boolean).join(' '))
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
  if(rigged)return correct({data:rigged})
  // 관절을 자동으로 정하지 못했으면 복원 결과에서 처음부터 고친다.
  subject=null
  if(frames.review)step('review')
  else inspect()
}

receive(()=>frames.ask?.contentWindow,(type,data)=>{
  if(type==='ready')frames.ask.contentWindow.postMessage({flow:'ask',data:{data:subject.data,saved:!!subject.card,questions:!!subject.questions}},location.origin)
  if(type==='back')leave()
  if(type==='done')corrected(data)
  if(type==='detail'){
    subject={...subject,data,questions:false}
    close('ask')
    inspect()
  }
})

receive(()=>frames.review?.contentWindow,(type,data)=>{
  // Copy instead of transferring, so a failed review can be opened again.
  if(type==='ready')frames.review.contentWindow.postMessage({flow:'review',data:subject?{...subject.data,saved:!!subject.card}:result},location.origin)
  if(type==='back'){
    if(subject)leave()
    else step('restore')
  }
  if(type==='battle'){
    subject??={}
    corrected(data)
  }
})
receive(()=>frames.battle?.contentWindow,(type,data)=>{
  if(type==='equipment'&&active){
    active.kit.update(data)
    if(active.id)gear.push(active.id,active.kit.snapshot())
  }
  if(type==='ready'){
    frames.battle.contentWindow.postMessage({flow:'battle',data:battleData},location.origin)
    battleData=null
    frames.battle.contentWindow.focus()
  }
  if(type==='back'){
    // Release the combat WebGL context before the review screen resumes.
    close('battle')
    gear.flush()
    active=null
    list()
    if(returnTo)step(returnTo)
    else if(frames.review)step('review')
    else restorePanel('done')
  }
})
window.addEventListener('beforeunload',e=>{
  if(worker||rearRun||result&&!made)e.preventDefault()
})
// 휴대폰은 앱을 닫기 전에 화면이 가려졌다고만 알리기도 한다.
document.addEventListener('visibilitychange',()=>{if(document.hidden)gear.flush()})
window.addEventListener('pagehide',()=>{gear.flush()})
setPhotos(photos)
step('photos')
list()
