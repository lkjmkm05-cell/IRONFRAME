import {CombatCore} from '../combat/core.js'
import {controls} from '../play/input.js'
import {FixedClock,interpolate} from './clock.js'
import {ConfigStore,readData,watchData} from './config-store.js'
import {createView} from './view.js'

const $=id=>document.getElementById(id)
const store=new ConfigStore(readData)
let core,view,previous,current,last,running=false

// Attack buttons arrive in stage 4. Until then the shared pad only moves.
const noAttacks={request(){},queued:null}
const pad=controls({fight:()=>noAttacks,active:()=>running,pause:()=>running?pause():resume()})
const clock=new FixedClock(()=>{
  previous=current
  core.tick(pad.read())
  current=core.snapshot()
})

function pause(){
  if(!running)return
  running=false
  pad.clear()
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
function showConfig({balance,ext}){
  $('walk').textContent=balance.base_movement.walk_speed_mps+' m/s'
  $('dash').textContent=balance.base_movement.boost_dash_speed_mps+' m/s'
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
function start(){
  core=new CombatCore(store.current)
  previous=current=core.snapshot()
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
  $('position').textContent=state.unit.x.toFixed(1)+', '+state.unit.z.toFixed(1)+' m'
  requestAnimationFrame(frame)
}
watchData(reload)
reload()
