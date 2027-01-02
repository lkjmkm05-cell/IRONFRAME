import {CombatCore} from '../combat/core.js'
import {bindInput} from './input.js'
import {FixedClock,interpolate} from './clock.js'
import {ConfigStore,readData,watchData} from './config-store.js'
import {createView} from './view.js'

const $=id=>document.getElementById(id)
const store=new ConfigStore(readData)
let core,view,previous,current,last,running=false

const states={WalkIdle:'지상',Airborne:'낙하',BoostDash:'대시',AerialAscent:'상승',ChaffStep:'채프 스텝',ShieldGuard:'가드',LandingVent:'착지 방열',OverheatShutdown:'오버히트'}
const input=bindInput({pad:$('pad'),thumb:$('thumb'),buttons:[...document.querySelectorAll('[data-control]')],
  active:()=>running,pause:()=>running?pause():resume()})
const names={standard_rifle:'라이플',auto_shotgun:'샷건',railgun:'레일건',micro_missile_pod:'미사일'}
let mode='idle',finished=false
function training(){
  if(mode==='walk')return {x:Math.cos(core.time*Math.PI/180)>=0?1:-1}
  if(mode==='guard')return {guard:true}
  if(mode==='attack'&&core.time%90===60)return {pressed:['fire']}
  return {}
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
  if(!current.unit.hp||!current.enemy.hp){
    finished=true
    $('retry').hidden=false
    $('retry').textContent=(!current.unit.hp&&!current.enemy.hp?'동시 격파':current.unit.hp?'표적 격파':'기체 파손')+' · 다시 훈련'
  }
})

function pause(){
  if(!running)return
  running=false
  input.clear()
  $('paused').hidden=false
}
function resume(){
  if(running||!core||!view||options.open)return
  clock.reset()
  previous=current
  running=true
  $('paused').hidden=true
}
$('pause').onclick=pause
$('resume').onclick=resume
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
function spawn(){
  mode=$('mode').value
  finished=false
  $('retry').hidden=true
  core=new CombatCore(store.current,{frame:$('frame').value,weapon:$('weapon').value,distance:Number($('distance').value)})
  previous=current=core.snapshot()
  clock.reset()
  input.clear()
}
const options=$('options')
const choices=['frame','weapon','mode','distance']
let saved
$('setup').onclick=()=>{
  saved=choices.map(id=>$(id).value)
  running=false
  input.clear()
  options.showModal()
}
$('deploy').onclick=()=>options.close('deploy')
$('close').onclick=()=>options.close('cancel')
options.oncancel=e=>{e.preventDefault();options.close('cancel')}
options.onclose=()=>{
  if(options.returnValue==='deploy')spawn()
  else choices.forEach((id,i)=>$(id).value=saved[i])
  showConfig(store.current)
  resume()
}
$('retry').onclick=spawn
function combatHud({unit,enemy,range,sync}){
  const status=u=>!u.hp?'격파':u.stun?'경직 '+u.stun:u.melee?'근접 돌진':states[u.state]+(u.stateTicks?' '+u.stateTicks:'')
  for(const [u,label,bar,action] of [[unit,'own','life','state'],[enemy,'foe','foelife','condition']]){
    $(label).textContent='HP '+Math.ceil(u.hp)+' / '+u.maxHp
    $(bar).value=u.hp/u.maxHp
    $(action).textContent=status(u)+' · 충격 '+Math.floor(u.stagger)
  }
  $('range').textContent=range.toFixed(1)+' m'
  $('lock').textContent=sync?'동기화':'비동기'
  $('ammo').textContent=names[core.player.weapon.id]+'  '+unit.ammo
  $('reload').textContent=unit.reload?'장전 '+(unit.reload/60).toFixed(1)+'초':unit.cooldown?'대기':'준비'
}
function showUnit({x,y,z,state,heat,redline}){
  if(options.open)$('position').textContent=[x,y,z].map(v=>(Math.round(v*10)/10+0).toFixed(1)).join(', ')+' m'
  const share=heat/core.config.balance.thermal_system.max_heat
  $('heat-value').textContent=(share*100).toFixed(1)+'%'
  $('heat-fill').style.transform='scaleX('+share+')'
  $('heat').className=state==='OverheatShutdown'?'overheat':redline?'redline':''
}
function start(){
  for(const f of store.current.balance.frames)$('frame').add(new Option(f.display_name,f.id))
  for(const [id,name] of Object.entries(names))$('weapon').add(new Option(name,id))
  spawn()
  try{view=createView($('world'))}
  catch(e){
    console.error(e)
    $('hint').textContent='WebGL을 지원하는 브라우저가 필요합니다'
    return
  }
  running=true
  requestAnimationFrame(frame)
}
function frame(now){
  const alpha=running?clock.advance(now):1
  const state=interpolate(previous,current,alpha)
  view.render(state,core.config,last===undefined?16:now-last)
  last=now
  if(options.open)$('tick').textContent=current.tick
  showUnit(state.unit)
  combatHud(state)
  requestAnimationFrame(frame)
}
watchData(reload)
reload()
