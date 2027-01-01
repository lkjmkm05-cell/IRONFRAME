import {baseUnit,unit} from './unit.js'
import {createBaseRobotRig} from '../base-robot-rig.js'
import {photoFlow} from './fit.js'
import {installShapes} from '../fit/shape-parts.js'
import {paintRobot} from '../fit/paint.js'
import {shapedRobot} from '../fit/shape.js'
import {field} from './view.js'
import {preview} from '../equipment/melee.js'
import {Match,goal} from './match.js'
import {controls} from './input.js'
import {modes} from '../rig-trial/motion.js'
import {pose as reviewPose} from '../artic/motion.js'
import {hosted,receive,send} from '../auto/frame.js'

const $=id=>document.getElementById(id)
const world=$('world'),effects=$('effects'),ctx=effects.getContext('2d')
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
let gearEditor
let page='loading',game,actor,graphics,last,miss=0,blocked=0
let mode='idle',time=0,angle=-.52,scale=1,speed=1,frozen=false,drag
const pad=controls({fight:()=>game,active:()=>page==='hud',pause:togglePause})

function show(next){
  pad.clear()
  page=next
  if(actor)actor.ready=null
  document.body.dataset.page=next
  for(const id of ['home','studio','hud','overlay','loading','photos','fitting','review','gear'])$(id).hidden=id!==next
  effects.hidden=next!=='hud'
  $('edge').style.boxShadow=''
  drag=null
}
function play(){
  game=new Match(actor.rig,Math.random,{gun:!!actor.gun,shield:!!actor.shield,melee:actor.weapon?.id,sheath:actor.sheath})
  miss=blocked=0
  show('hud')
}
function overlay(){
  const end=game.result
  $('code').textContent=end?end==='won'?'승리':'패배':'전투 중단'
  $('headline').textContent=end?end==='won'?'요격 성공':'기체 파손':'일시 정지'
  $('summary').textContent='격추 '+game.kills+' / '+goal+'　·　남은 HP '+game.hp
  $('resume').hidden=!!end
  show('overlay')
}
function togglePause(){
  if(page==='hud')overlay()
  else if(page==='overlay'&&!game.result)show('hud')
}
function pauseOnBlur(){if(page==='hud')overlay()}
window.addEventListener('blur',pauseOnBlur)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseOnBlur()})
$('start').onclick=$('retry').onclick=play
$('resume').onclick=$('pause').onclick=togglePause
$('leave').onclick=$('back').onclick=()=>{
  angle=-.52;time=0;lens(1)
  show('home')
}
$('fullscreen').hidden=!document.fullscreenEnabled
$('fullscreen').onclick=()=>{
  const change=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
  change.catch(()=>{$('fullscreen').hidden=true})
}

const moves=[...document.querySelectorAll('[data-move]')]
function select(name){
  mode=name;time=0;frozen=false
  $('freeze').textContent='Ⅱ'
  for(const b of moves)b.setAttribute('aria-pressed',String(b.dataset.move===mode))
}
for(const button of moves)button.onclick=()=>select(button.dataset.move)
$('inspect').onclick=()=>{
  select('idle');angle=.85;lens(1)
  show('studio')
}
$('slow').onclick=()=>{
  speed=speed===.25?1:speed/2
  $('slow').textContent=speed+'×'
}
$('freeze').onclick=()=>{
  frozen=!frozen
  $('freeze').textContent=frozen?'▶':'Ⅱ'
}
// 얼굴은 온몸 화면에서 너무 작다. 확대할수록 얼굴 쪽으로 다가가고, 얼굴 버튼은 정면에서 바로 크게 보여 준다.
function lens(next){
  scale=clamp(next,.64,6)
  $('closer').setAttribute('aria-pressed',String(scale>2.5))
}
$('plus').onclick=()=>lens(scale*1.25)
$('minus').onclick=()=>lens(scale/1.25)
$('closer').onclick=()=>{
  if(scale>2.5)return lens(1)
  select('idle');angle=0;lens(4.4)
}
world.onpointerdown=e=>{
  if(page!=='studio'&&page!=='home'&&page!=='review'&&page!=='gear')return
  world.setPointerCapture(e.pointerId)
  drag={x:e.clientX,angle,id:e.pointerId}
}
world.onpointermove=e=>{
  if(drag?.id===e.pointerId)angle=drag.angle+(e.clientX-drag.x)*.011
}
world.onlostpointercapture=()=>{drag=null}

// Health bars and warning marks are screen sized, independent of GPU scale.
function drawHud({target,project,mode},events){
  const w=world.clientWidth,h=world.clientHeight,ratio=Math.min(devicePixelRatio,1.6)
  if(effects.width!==Math.floor(w*ratio)||effects.height!==Math.floor(h*ratio)){
    effects.width=w*ratio;effects.height=h*ratio
    ctx.setTransform(ratio,0,0,ratio,0,0)
  }
  ctx.clearRect(0,0,w,h)
  for(const f of game.foes){
    const [x,y]=project(f.x,3.23,f.z)
    const danger=f.t<.54
    if(x<20||x>w-20||y<18||y>h-12){
      const a=Math.atan2(y-h/2,x-w/2)
      ctx.save()
      ctx.translate(clamp(x,16,w-16),clamp(y,24,h-24))
      ctx.rotate(a);ctx.beginPath()
      ctx.moveTo(7,0);ctx.lineTo(-5,6);ctx.lineTo(-2,0);ctx.lineTo(-5,-6)
      ctx.fillStyle=danger?'#ffbb69':'#ff8269';ctx.fill();ctx.restore()
      continue
    }
    ctx.fillStyle='#08141ae0';ctx.fillRect(x-17,y-3,34,7)
    ctx.fillStyle=danger?'#ffca6a':f.flash?'#fff':'#ff725a'
    for(let i=0;i<f.hp;i++)ctx.fillRect(x-15+i*10.5,y-1,9,3)
    if(danger||f===target){
      ctx.beginPath()
      ctx.moveTo(x,y-7);ctx.lineTo(x-5,y-13);ctx.lineTo(x+5,y-13)
      if(!danger)ctx.fillStyle='#fafffb'
      ctx.fill()
    }
  }
  if(game.sheath)$('strike-name').textContent=game.stowed||game.motor.action==='melee'&&game.drawing?'발도':game.weapon.label
  $('hp').textContent=game.hp
  $('life').style.width=game.hp+'%'
  $('life').style.background=game.hp<=30?'#ff7752':''
  $('score').textContent=game.kills
  $('edge').style.boxShadow=game.hit?'inset 0 0 14vmin rgba(255,54,23,'+game.hit*2.4+')':''
  for(const kind of ['punch','kick'])$(kind).classList.toggle('swing',mode===kind||kind==='punch'&&game.gun&&game.aim===1)
  for(const e of events){
    if(e.kind)miss=e.type==='miss'?game.time+.66:0
    if(e.type==='block')blocked=game.time+.5
  }
  const cue=$('cue')
  cue.hidden=game.time>=blocked&&game.time>=miss&&game.time>3.1
  cue.textContent=game.time<blocked?'방패로 막음':game.time<miss?'빗나감 · 더 가까이 접근하세요':hosted&&$('origin').textContent==='기본 기체'?'기본 기체 · 가까운 적을 향해 자동 조준':'가까운 적을 향해 자동 조준'
}
function frame(now){
  const dt=last===undefined?.016:clamp((now-last)*.001,0,.1)
  last=now
  if(page==='hud'){
    const events=game.step(dt,pad.read())
    drawHud(graphics.battle(game,dt,events),events)
    if(game.result)overlay()
  }else if(page==='home'||page==='review'){
    time+=dt
    graphics.hangar('idle',time/modes.idle.period,angle+.12*Math.sin(time*.61),dt,false,1,page==='review')
  }else if(page==='gear'){
    graphics.hangar('idle',0,angle,dt,false,1,false,true)
  }else if(page==='studio'){
    if(!frozen)time+=speed*dt
    // 사격과 막기는 대기 동작 위에 팔 자세만 얹는다.
    const shoot=mode==='punch'&&actor.gun,block=mode==='block',held=shoot||block
    const t=time%1.6,up=Math.min(1,t/.15,Math.max(0,(1.5-t)/.15))
    actor.ready={melee:preview(actor.weapon,mode,time,actor.sheath),aim:shoot?up:0,yaw:0,recoil:shoot&&t>.3&&t<1.3?Math.max(0,1-(t-.3)%.38/.16):0,block:block?up:0}
    const base=held||mode==='draw'||mode==='sheathe'?'idle':mode
    graphics.hangar(base,time/modes[base].period,angle,dt,true,scale)
  }
  requestAnimationFrame(frame)
}
function message(title,detail,choose){
  show('loading')
  $('state').textContent=title
  $('message').textContent=detail
  $('default-unit').hidden=!choose
  if(hosted)$('default-unit').textContent='기본 기체로 전투'
  $('fit-open').hidden=!choose||hosted
  $('import').hidden=!choose||hosted
  $('return').hidden=!hosted||title==='기체 준비 중'
}
function display(next,destination){
  try{
    gearEditor?.resetLabels()
    gearEditor=null
    $('gear-open').hidden=false
    actor=next
    if(graphics)graphics.replace(actor)
    else{
      graphics=field(world,actor)
      requestAnimationFrame(frame)
    }
    angle=-.52
    time=0
    graphics.hangar('idle',0,angle,.016,false,1,destination==='review')
    show(destination)
  }catch(e){
    message('3D 화면을 시작할 수 없습니다','WebGL을 지원하는 Chrome으로 여세요. '+e.message,false)
  }
}
async function load(create){
  message('기체 준비 중','메시와 관절을 연결하고 있습니다.',false)
  try{
    const next=await create()
    if(!hosted)$('rework').hidden=true
    display(next,'home')
  }catch(e){
    message('기체를 열 수 없습니다',(hosted?'관절과 파츠를 확인하세요. ':'최신 Chrome에서 Rig17 또는 Battle17 HTML 파일을 선택하세요. ')+e.message,true)
  }
}
world.addEventListener('webglcontextlost',()=>{
  message('그래픽 연결이 끊겼습니다','다른 앱을 닫고 파일을 다시 열어 주세요.',false)
})
function parse(text){
  if(!text)throw Error('기체 데이터가 없습니다.')
  return JSON.parse(text)
}
$('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  // Only parse the data block. Never evaluate scripts from a selected file.
  $('origin').textContent='17장 복원 기체'
  load(async()=>{
    const html=await file.text()
    return unit(parse(html.match(/<script type="application\/json" id="rig-data">([^<]+)<\/script>/)?.[1]))
  })
}
async function openGear(saved={},open=true){
  try{
    if(!gearEditor){
      const {editor}=await import('../equipment/editor.js')
      const css=document.createElement('link')
      css.rel='stylesheet';css.href=new URL('../equipment/editor.css',import.meta.url)
      document.head.append(css)
      gearEditor=editor(actor,{done:()=>show('home'),changed:data=>hosted&&send('equipment',data),labels:({right,shield,weapon,sheath})=>{
        for(const b of moves)if(['draw','sheathe'].includes(b.dataset.move))b.hidden=!sheath
        const label=right==='blade'?weapon?.label??'베기':right==='gun'?'사격':'주먹'
        $('block').hidden=$('block-key').hidden=!shield
        moves.find(b=>b.dataset.move==='block').hidden=!shield
        document.body.classList.toggle('shielded',!!shield)
        $('punch').querySelector('use').setAttribute('href',right==='gun'?'#gun-icon':'#punch-icon')
        $('mission').textContent=right==='gun'?'사격과 발차기로 드론 10기를 격추하세요.':'근접 공격으로 드론 10기를 격추하세요.'
        $('strike-name').textContent=$('strike-key').textContent=label
        moves.find(b=>b.dataset.move==='punch').textContent=label
      }})
      await gearEditor.restore(saved)
    }
    if(open){angle=-.78;gearEditor.open();show('gear')}
  }catch{
    $('gear-open').textContent='무기 다시 열기'
    show('home')
  }
}
$('gear-open').onclick=()=>openGear()
async function startBase(){
  $('origin').textContent='기본 기체'
  await load(()=>baseUnit(createBaseRobotRig()))
  if(hosted&&page==='home')play()
}
$('default-unit').onclick=startBase
const embedded=$('rig-data')
if(embedded){
  const source=embedded.textContent
  load(()=>unit(parse(source)))
  embedded.remove()
}else if(hosted){
  $('rework').hidden=false
  $('rework').textContent=$('return').textContent='‹ 복원 결과'
  $('rework').onclick=$('return').onclick=()=>send('back')
  receive(()=>window.parent,async(type,data)=>{
    if(type!=='battle')return
    if(data.base){
      $('rework').textContent=$('return').textContent='‹ 사진으로 돌아가기'
      startBase()
      return
    }
    if(data.saved)$('rework').textContent=$('return').textContent='‹ 내 로봇'
    $('origin').textContent=data.saved||'내 사진으로 만든 기체'
    if(data.notice){
      const note=document.createElement('div')
      note.className='photo-notice'
      note.textContent=data.notice
      $('home').append(note)
    }
    await load(()=>unit(data,reviewPose))
    if(page==='home'){
      $('gear-open').hidden=false
      if(data.editEquipment||Object.keys(data.equipment??{}).length)await openGear(data.equipment,data.editEquipment)
    }
  })
  send('ready')
}else{
  const choose=()=>message('전투 기체 선택','바로 시작하려면 기본 기체를 선택하세요. 사진 9장이나 저장한 기체 파일도 사용할 수 있습니다.',true)
  const edit=photoFlow({show,choose,play,preview(result){
    const fitted=Object.keys(result.reasons).length<Object.keys(result.values).length
    const model=fitted?shapedRobot(result.values):createBaseRobotRig()
    const shape=installShapes(model.parts,result.shapes)
    const paint=paintRobot(model.parts,{...result.colors,...shape.colors})
    $('origin').textContent=fitted||paint.count?'사진 맞춤 기체':'기본 기체'
    $('rework').hidden=false
    $('rework').textContent='사진 바꾸기'
    $('rework').onclick=edit
    display(baseUnit(model),'review')
    return {...paint,selectShape:shape.select}
  }})
  choose()
}
