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
const clock=new FixedClock(()=>{
  previous=current
  core.tick(input.take())
  current=core.snapshot()
})

function pause(){
  if(!running)return
  running=false
  input.clear()
  $('paused').hidden=false
}
function resume(){
  if(running||!core||!view)return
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
  core=new CombatCore(store.current,{frame:$('frame').value})
  previous=current=core.snapshot()
  clock.reset()
  input.clear()
}
$('frame').onchange=()=>{spawn();showConfig(store.current);$('frame').blur()}
function showUnit({x,y,z,state,stateTicks,heat,redline}){
  $('state').textContent=states[state]+(stateTicks?' '+stateTicks:'')
  $('position').textContent=[x,y,z].map(v=>(Math.round(v*10)/10+0).toFixed(1)).join(', ')+' m'
  const share=heat/core.config.balance.thermal_system.max_heat
  $('heat-value').textContent=(share*100).toFixed(1)+'%'
  $('heat-fill').style.transform='scaleX('+share+')'
  $('heat').className=state==='OverheatShutdown'?'overheat':redline?'redline':''
}
function start(){
  for(const f of store.current.balance.frames)$('frame').add(new Option(f.display_name,f.id))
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
  $('tick').textContent=current.tick
  showUnit(state.unit)
  requestAnimationFrame(frame)
}
watchData(reload)
reload()
