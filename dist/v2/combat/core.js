// Deterministic match state. One call to tick() is one sixtieth of a second,
// so nothing here receives elapsed time. Stage 1 covers heat and movement.
import {ThermalUnit} from './thermal.js'
import {Mover} from './movement.js'
import {InputBuffer} from './input-buffer.js'

const axis=v=>Number.isFinite(v)?v:0
const timed=['LandingVent','OverheatShutdown','ChaffStep']

function readStick(command){
  let x=axis(command.x),z=axis(command.z),length=Math.hypot(x,z)
  if(length<=.09)return null
  if(length>1){x/=length;z/=length;length=1}
  return {x,z,length}
}

export class CombatCore {
  constructor(config,{frame='medium_standard'}={}){
    this.config=config
    this.pending=null
    this.time=0
    this.thermal=new ThermalUnit(config,frame)
    this.mover=new Mover()
    this.buffer=new InputBuffer()
    this.cuttingHoming=false
  }
  // A new config takes effect at a tick boundary, never in the middle of one.
  useConfig(config){this.pending=config}
  // command: x and z from -1 to 1, boost and guard while held, and pressed
  // with the 'boost' and 'step' presses made since the previous tick.
  tick(command={}){
    if(this.pending){this.config=this.thermal.config=this.pending;this.pending=null}
    this.time++
    const {config,thermal,mover,buffer}=this,stick=readStick(command)
    for(const kind of command.pressed||[])
      if(kind==='boost'||kind==='step')buffer.press(kind,config.ticks.inputBuffer)

    thermal.release(command)
    if(command.guard&&thermal.state!=='ShieldGuard')thermal.startGuard()
    const started=buffer.consume(kind=>kind==='step'?thermal.startStep():stick?thermal.startDash():thermal.startAscent())
    if(started)mover.aim(started,stick,config)

    // A timed state still owns the tick on which it runs out.
    const before=thermal.state
    this.cuttingHoming=thermal.homingCutTicks>0
    thermal.tick()
    mover.advance(timed.includes(before)?before:thermal.state,thermal,stick,config)
  }
  snapshot(){
    const {x,y,z,yaw,warp}=this.mover,t=this.thermal
    return {tick:this.time,unit:{x,y,z,yaw,warp,frame:t.frameId,state:t.state,stateTicks:t.stateTicks,heat:t.heat,
      redline:t.isRedline,guarding:t.isGuarding,cuttingHoming:this.cuttingHoming}}
  }
}
