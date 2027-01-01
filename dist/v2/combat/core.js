// Deterministic match state. One call to tick() is one sixtieth of a second,
// so nothing here receives elapsed time. Stage 0 has only walking.
import {TICK_RATE} from './config.js'

const clamp=(x,limit)=>Math.max(-limit,Math.min(limit,x))
const axis=v=>Number.isFinite(v)?v:0

export class CombatCore {
  constructor(config){
    this.config=config
    this.pending=null
    this.time=0
    // warp changes whenever the unit is placed instead of moved, so the view
    // knows not to interpolate across the gap.
    this.unit={x:0,z:0,yaw:Math.PI,warp:0}
  }
  // A new config takes effect at a tick boundary, never in the middle of one.
  useConfig(config){this.pending=config}
  tick(command={}){
    if(this.pending){this.config=this.pending;this.pending=null}
    this.time++
    const {balance,ext}=this.config,u=this.unit
    let x=axis(command.x),z=axis(command.z)
    const length=Math.hypot(x,z)
    if(length>1){x/=length;z/=length}
    if(length>.09){
      const step=balance.base_movement.walk_speed_mps/TICK_RATE
      const {width,depth}=balance.metadata.arena_size_m,radius=ext.physics.unit_radius_m
      u.x=clamp(u.x+x*step,width/2-radius)
      u.z=clamp(u.z+z*step,depth/2-radius)
      u.yaw=Math.atan2(x,z)
    }
  }
  snapshot(){return {tick:this.time,unit:{...this.unit}}}
}
