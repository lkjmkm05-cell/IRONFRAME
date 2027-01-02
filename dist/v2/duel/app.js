import {CombatCore} from '../combat/core.js'
import {bindInput} from './input.js'
import {FixedClock,interpolate} from './clock.js'
import {ConfigStore,readData,watchData} from './config-store.js'
import {createView} from './view.js'
import {Sight} from './sight.js'
import {Hud,weapons} from './hud.js'
import {Buzz,Shake,loadSettings,react,saveSettings} from './feel.js'
import {Sound,place} from './sound.js'
import {arm,baseRobot} from './puppet.js'
import {Crew,lineup,loadSquad,marks,outlook,saveSquad,seats} from './squad.js'
import {disposeBody} from '../play/view.js'
import {unit} from '../play/unit.js'
import {pose} from '../artic/motion.js'
import {hangar} from '../auto/hangar.js'

const $=id=>document.getElementById(id)
const store=new ConfigStore(readData)
const garage=hangar()
let core,view,previous,current,last,running=false
let sortied=false
// 자리마다 고르는 상자. 예비에는 성능이 없다.
const fields=[['robot','frame','weapon'],['robot2','frame2','weapon2'],['robot3',null,'weapon3']]
const squad=()=>fields.map(([robot,frame,weapon])=>({robot:$(robot).value,frame:frame?$(frame).value:undefined,weapon:$(weapon).value}))
const line=()=>lineup(squad())
const robotNames=new Map([['','기본 기체']])
let lives=0
const pick=list=>list[Math.floor(Math.random()*list.length)]
// 봇의 성격은 출격할 때마다 정한다. 무작위는 여기서만 고르고 전투에는 결과만 넘긴다.
const temper=id=>$(id).value||pick(Object.keys(store.current.styles))

// 타격감. 끄거나 켜도 전투 결과는 같다.
const feel=loadSettings(),sound=new Sound(),buzz=new Buzz(),shake=new Shake()
const calm=matchMedia('(prefers-reduced-motion: reduce)')
let events=[]
sound.setVolume(feel.volume)
function impacts(state){
  const {holds,shake:size,buzz:ms,sounds}=react(events)
  for(const [slot,ticks] of holds)view.hold(slot,ticks)
  if(size&&feel.shake&&!calm.matches)shake.hit(size)
  if(feel.buzz)buzz.play(ms)
  for(const e of events){
    if(e.type==='block')view.spark(e)
    if(e.type==='bossAttack')view.fire(e)
  }
  for(const {name,event} of sounds){
    const {gain,pan}=place(state,event)
    sound.play(name,event.tick,gain,pan)
  }
  events=[]
}
function bindFeel(){
  const save=()=>saveSettings(feel)
  $('volume').value=[...$('volume').options].map(o=>o.value).reduce((a,b)=>Math.abs(b-feel.volume)<Math.abs(a-feel.volume)?b:a)
  $('volume').onchange=()=>{feel.volume=Number($('volume').value);sound.setVolume(feel.volume);sound.unlock();sound.preview();save()}
  $('buzz').checked=feel.buzz&&buzz.works;$('buzz').disabled=!buzz.works
  $('buzz-note').textContent=buzz.works?'':'이 기기는 지원하지 않습니다'
  $('buzz').onchange=()=>{feel.buzz=$('buzz').checked;save()}
  const motion=()=>{$('shake').checked=feel.shake&&!calm.matches;$('shake').disabled=calm.matches;$('shake-note').textContent=calm.matches?'기기의 동작 줄이기가 켜져 있습니다':''}
  motion();calm.addEventListener?.('change',motion)
  $('shake').onchange=()=>{feel.shake=$('shake').checked;save()}
}
bindFeel()

const input=bindInput({pad:$('pad'),thumb:$('thumb'),buttons:[...document.querySelectorAll('[data-control]')],
  active:()=>running&&!finished,pause:()=>running?pause():resume()})
const names=weapons,hud=new Hud()
let mode='idle',finished=false,sight
const look=()=>sight.tick(current,core.config.weapons[core.player.weapon.id],core.config.strikes[0])
function training(){
  if(mode==='walk')return {x:Math.cos(core.time*Math.PI/180)>=0?1:-1}
  if(mode==='guard')return {guard:true}
  if(mode==='attack'&&core.time%90===60)return {pressed:['fire']}
  return mode==='bot'?undefined:{}
}
const clock=new FixedClock(()=>{
  previous=current
  if(finished)return
  const command=input.take()
  const {unit,enemy}=current
  const yaw=Math.atan2(enemy.x-unit.x,unit.z-enemy.z)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const {x,z}=command
  core.tick({...command,x:x*c-z*s,z:x*s+z*c},training())
  current=core.snapshot()
  events.push(...core.events)
  look()
  if(current.unit.warp!==previous.unit.warp){
    input.clear()
    const {sortie,frame}=current.unit
    tell(seats[sortie]+' · '+robotNames.get(line()[sortie].robot)+(frame==='stripped_emergency'?' · 응급 기체':''),1000)
  }
  if(current.result||!current.unit.hp||!current.enemy.hp){
    finished=true
    input.clear()
    if(current.result)sound.play(current.result,core.time)
    $('report').hidden=false
    const results={win:'승리',loss:'패배',draw:'무승부'}
    $('outcome').textContent=results[current.result]??(!current.unit.hp&&!current.enemy.hp?'동시 격파':current.unit.hp?'표적 격파':'기체 파손')
    $('summary').textContent=core.boss?'남은 보급 '+current.supply[0]+'% · 보스 HP '+Math.ceil(current.enemy.hp):current.supply?'최종 보급　아군 '+current.supply[0]+'%  /  상대 '+current.supply[1]+'%':''
    $('retry').textContent=current.supply?'다시 대전':'다시 훈련'
  }
})

function pause(){
  if(!running)return
  running=false
  input.clear()
  quiet()
  $('paused').hidden=false
}
function quiet(){sound.pause();buzz.stop()}
function resume(){
  if(running||!core||!view||!sortied||options.open)return
  clock.reset()
  previous=current
  running=true
  sound.resume()
  $('paused').hidden=true
}
$('pause').onclick=pause
$('resume').onclick=()=>{sound.unlock();resume()}
window.addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})

function problem(title,detail){
  $('problem').hidden=!detail
  $('problem-title').textContent=title
  $('problem-detail').textContent=detail
}
function showConfig({balance,ext,frames}){
  $('walk').textContent=balance.base_movement.walk_speed_mps+' m/s'
  $('dash').textContent=+(balance.base_movement.boost_dash_speed_mps*frames[$('frame').value].dash_speed_mult).toFixed(2)+' m/s'
  $('version').textContent=balance.metadata.balance_version+' / '+ext.metadata.ext_version
}
async function reload(){
  const changed=await store.reload()
  if(changed){
    if(core)core.useConfig(store.current)
    else start()
    showConfig(store.current)
  }
  problem(store.current?'수치 파일 오류 · 직전 설정으로 계속합니다':'전투를 시작할 수 없습니다',store.error)
}
const solo=()=>$('battle').value==='boss'
const together=()=>$('battle').value==='boss-team'
const bossMode=()=>solo()||together()
const sizeOfTeam=()=>together()?2:solo()?1:Number($('battle').value)
function spawn(){
  const boss=bossMode(),teamSize=sizeOfTeam()
  mode=teamSize?'bot':$('mode').value
  finished=false
  $('report').hidden=true
  $('hud').classList.toggle('match',!!teamSize)
  $('format').textContent=teamSize?teamSize+' 대 '+teamSize:''
  $('versus').hidden=!teamSize||boss
  $('boss-panel').hidden=!boss
  $('hud').classList.toggle('boss',boss)
  $('hud').classList.toggle('coop',together())
  $('target').hidden=boss
  const styles=boss?together()?[,,temper('partner-style')]:[]:
    teamSize?[undefined,temper('opponent-style'),temper('partner-style'),temper('rival-style')]:[]
  const awakening=store.current.awakening.enabled&&$('awakening').value==='on'
  $('awake-hint').hidden=!awakening
  core=new CombatCore(store.current,{teamSize,boss,styles,awakening,level:boss?$('boss-level').value:$('level').value,arena:teamSize&&$('arena').value||null,seed:Math.floor(Math.random()*2**31),frame:$('frame').value,weapon:$('weapon').value,lineup:teamSize?line():undefined,distance:Number($('distance').value),
    enemyFrame:teamSize?$('opponent').value:'medium_standard',allyFrame:$('partner').value,rivalFrame:$('rival').value})
  lives=teamSize?outlook(store.current,line(),teamSize).count:0
  previous=current=core.snapshot()
  sight=new Sight()
  look()
  clock.reset()
  input.clear()
  events=[]
  shake.reset()
  sound.reset()
  view?.calm()
}
const options=$('options')
const choices=[...fields.flat().filter(Boolean),'battle','boss-robot','boss-level','awakening','mode','distance','opponent','partner','rival','arena','level','opponent-style','partner-style','rival-style']
function setFields(){
  const size=sizeOfTeam()
  options.classList.toggle('coop',together())
  $('awakening').closest('div').hidden=!store.current.awakening.enabled
  $('mode-row').hidden=!!size
  $('arena-row').hidden=!size
  $('boss-rules').hidden=$('boss-row').hidden=$('boss-level-row').hidden=!bossMode()
  $('boss-supply-note').textContent=together()?'아군과 보급을 함께 씁니다. 보급이 0%면 패배합니다.':'내 보급이 0%면 패배합니다.'
  $('rules').hidden=$('opponent-row').hidden=$('level-row').hidden=!size||bossMode()
  $('partner-row').hidden=size!==2
  $('rival-row').hidden=size!==2||bossMode()
  const emergency=$('frame').querySelector('[value="stripped_emergency"]')
  if(emergency){
    emergency.disabled=!!size
    if(size&&emergency.selected)$('frame').value='medium_standard'
  }
  $('first').textContent=size?'1번':'로봇'
  for(const [i,id] of ['seat2','seat3'].entries()){
    $(id).hidden=!size
    $(id).classList.toggle('same',$(fields[i+1][0]).value==='same')
  }
  $('outlook').hidden=!size
  if(size)$('outlook').textContent=outlook(store.current,line(),size).text
}
$('battle').onchange=setFields
for(const id of fields.flat())if(id)$(id).onchange=setFields
let saved
$('setup').onclick=prepare
function prepare(){
  if(!core)return
  saved=choices.map(id=>$(id).value)
  running=false
  input.clear()
  quiet()
  setFields()
  $('note').textContent=''
  $('close').hidden=!sortied
  $('paused').hidden=true
  options.returnValue=''
  options.showModal()
}
// 사진 로봇은 고른 뒤에 읽는다. 열지 못하면 출격하지 않고 다른 로봇을 고르게 한다.
const crew=new Crew(async id=>{
  // A boss needs its own rig even when it uses the player's photo.
  if(id.startsWith('boss:'))id=id.slice(5)
  if(!id)return {actor:baseRobot(),missing:[]}
  const {body,slots}=await garage.open(Number(id))
  const actor=await unit(body,pose)
  return {actor,missing:await arm(actor,slots)}
},({actor})=>disposeBody(actor.body))
async function equip(){
  const ids=(sizeOfTeam()?line():line().slice(0,1)).map(r=>r.robot)
  if(bossMode())ids.push('boss:'+$('boss-robot').value)
  const found=await crew.gather(ids,(i,n)=>$('note').textContent='기체를 준비하고 있습니다.'+(n>1?' ('+i+'/'+n+')':''))
  const actors=found.robots.map(r=>r.actor)
  if(view)view.field(actors)
  else{
    view=createView($('world'),actors)
    requestAnimationFrame(frame)
  }
  crew.settle(found)
  const missing=[...new Set(found.robots.flatMap(r=>r.missing))]
  tell(missing.length?'불러오지 못한 무기를 빼고 출격했습니다: '+missing.join(', '):'')
}
let telling
function tell(text,ms=6000){
  clearTimeout(telling)
  $('notice').textContent=text
  if(text)telling=setTimeout(()=>$('notice').textContent='',ms)
}
let busy=false
$('deploy').onclick=async()=>{
  if(busy)return
  // 휴대전화는 손으로 누른 순간에만 소리를 켤 수 있다.
  sound.unlock()
  busy=$('deploy').disabled=$('close').disabled=true
  $('note').textContent='기체를 준비하고 있습니다.'
  try{
    await equip()
    saveSquad(squad())
    sortied=true
    options.close('deploy')
  }catch(e){
    console.error(e)
    $('note').textContent=/WebGL/i.test(e.message)?'3D 화면을 열 수 없습니다. WebGL을 지원하는 브라우저에서 여세요.'
      :(e.seat===3?'보스 ':sizeOfTeam()?seats[e.seat??0]+' ':'이 ')+'로봇을 열지 못했습니다. 다른 로봇을 고르세요. ('+e.message+')'
  }finally{busy=$('deploy').disabled=$('close').disabled=false}
}
$('close').onclick=()=>{sound.unlock();options.close('cancel')}
options.oncancel=e=>{e.preventDefault();if(sortied&&!busy)options.close('cancel')}
options.onclose=()=>{
  if(options.returnValue==='deploy')spawn()
  else choices.forEach((id,i)=>$(id).value=saved[i])
  setFields()
  showConfig(store.current)
  resume()
}
$('retry').onclick=spawn
// 사진은 로봇마다 한 번만 주소를 만든다.
const faces=new Map()
function face(id){
  if(!faces.has(id)){
    const thumb=cards.find(c=>String(c.id)===id)?.thumb
    faces.set(id,thumb?URL.createObjectURL(thumb):'')
  }
  return faces.get(id)
}
function battleHud(state){
  const {unit,enemy,supply}=state
  hud.update(state,core,sight,{squad:lives?marks(unit.sortie,lives):'',
    enemyName:core.boss?robotNames.get($('boss-robot').value):supply?'상대 '+(enemy.slot===1?'01':'02')+' '+core.bots[enemy.slot].style.name:'훈련 표적'})
  hud.portrait(face(line()[lives?unit.sortie:0].robot))
  hud.scan(state,core)
  if(!options.open)return
  $('tick').textContent=current.tick
  $('position').textContent=[unit.x,unit.y,unit.z].map(v=>(Math.round(v*10)/10+0).toFixed(1)).join(', ')+' m'
}
const arrows=Array.from({length:4},()=>{
  const arrow=document.createElement('i')
  arrow.hidden=true
  $('threats').append(arrow)
  return arrow
})
function threats(marks){
  arrows.forEach((arrow,i)=>{
    const mark=marks[i]
    arrow.hidden=!mark
    if(!mark)return
    arrow.className=mark.hot?'hot':''
    if(mark.name)arrow.dataset.attack=mark.name
    else delete arrow.dataset.attack
    arrow.style.setProperty('--counter',-mark.angle+'rad')
    arrow.style.transform='rotate('+mark.angle+'rad)'
  })
}
function start(){
  for(const f of store.current.balance.frames){
    $('frame').add(new Option(f.display_name,f.id))
    if(!f.is_emergency_mode)for(const id of ['frame2','opponent','partner','rival'])$(id).add(new Option(f.display_name,f.id))
  }
  for(const a of Object.values(store.current.arenas))$('arena').add(new Option(a.name,a.id))
  $('arena').add(new Option('평지',''))
  $('arena').selectedIndex=0
  for(const l of Object.values(store.current.levels))$('level').add(new Option(l.name,l.id,false,l.id==='normal'))
  for(const id of ['opponent-style','partner-style','rival-style']){
    for(const s of Object.values(store.current.styles))$(id).add(new Option(s.name,s.id))
    $(id).add(new Option('무작위',''))
    $(id).selectedIndex=0
  }
  for(const [id,name] of Object.entries(names))for(const box of ['weapon','weapon2','weapon3'])$(box).add(new Option(name,id))
  const options=id=>[...$(id).options].map(o=>o.value)
  loadSquad(cards,new URLSearchParams(location.search).get('robot'),options('frame2'),options('weapon')).forEach((seat,i)=>{
    const [robot,frame,weapon]=fields[i]
    $(robot).value=seat.robot
    if(frame)$(frame).value=seat.frame
    $(weapon).value=seat.weapon
  })
  spawn()
  prepare()
}
// 만든 로봇을 최근에 쓴 순서로 보여 준다. 저장소를 못 열어도 기본 기체로 대전할 수 있다.
const gearNames={blade:'칼',gun:'총',shield:'방패'}
let cards=[]
async function robots(){
  cards=await garage.list().catch(()=>[])
  for(const card of cards)robotNames.set(String(card.id),card.name)
  for(const card of cards)for(const id of ['robot','robot2','robot3','boss-robot'])$(id).add(new Option([card.name,...(card.gear??[]).map(k=>gearNames[k]).filter(Boolean)].join(' · '),card.id))
  $('make').hidden=!!cards.length
}
function frame(now){
  const alpha=running?clock.advance(now):1
  const state=interpolate(previous,current,alpha)
  const elapsed=last===undefined?16:now-last
  impacts(state)
  const {marks,label}=view.render(state,core.config,elapsed,running,sight.state,shake.move(running?Math.min(.1,elapsed/1000):0),core.arena,core.boss?.rules)
  threats(marks)
  last=now
  battleHud(state)
  if(core.boss)hud.placeBoss(label,state,marks)
  else hud.place(label,sight)
  requestAnimationFrame(frame)
}
watchData(reload)
robots().then(reload)
