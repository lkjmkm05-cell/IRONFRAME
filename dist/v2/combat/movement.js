// Position of one unit. The thermal state decides what movement is allowed.
import {TICK_RATE} from './config.js'
import {push} from './arena.js'

const clamp=(v,limit)=>Math.max(-limit,Math.min(limit,v))

export class Mover {
  constructor(){
    // warp changes whenever the unit is placed instead of moved, so the view
    // knows not to interpolate across the gap.
    Object.assign(this,{x:0,y:0,z:0,vy:0,yaw:Math.PI,warp:0,dir:{x:0,z:-1},step:0,stepTicks:1,stepDistance:0})
  }
  // stick is null when neutral. A dash then goes forward and a step backward.
  aim(kind,stick,config){
    const side=kind==='step'?-1:1
    this.dir=stick?{x:stick.x/stick.length,z:stick.z/stick.length}:{x:side*Math.sin(this.yaw),z:side*Math.cos(this.yaw)}
    if(kind==='step'){
      this.step=0
      this.stepTicks=config.ticks.chaffStep
      this.stepDistance=config.ext.chaff_step.distance_m
    }
  }
  // phase is the action that owns this tick, even if it ended on it.
  advance(phase,thermal,stick,config,towers=[],radius=config.ext.physics.unit_radius_m){
    const {balance,ext}=config,walk=balance.base_movement.walk_speed_mps/TICK_RATE
    let dx=0,dz=0
    const go=speed=>{if(stick){dx=stick.x*speed;dz=stick.z*speed;this.yaw=Math.atan2(dx,dz)}}
    if(phase==='BoostDash'){
      if(stick)this.dir={x:stick.x/stick.length,z:stick.z/stick.length}
      const red=thermal.isRedline?balance.redline_system.dash_speed_mult:1
      const mult=thermal.awaken?.left?Math.max(red,thermal.awaken.rules.dash_speed_mult):red
      const speed=thermal.age<=config.ticks.dashStartup?walk:
        balance.base_movement.boost_dash_speed_mps*thermal.frame.dash_speed_mult*mult/TICK_RATE
      dx=this.dir.x*speed;dz=this.dir.z*speed
      this.yaw=Math.atan2(dx,dz)
    }else if(phase==='ChaffStep'){
      const at=n=>this.stepDistance*(1-(1-n/this.stepTicks)**2)
      const move=at(this.step+1)-at(this.step)
      this.step++
      dx=this.dir.x*move;dz=this.dir.z*move
    }else if(phase==='OverheatShutdown')go(walk*balance.thermal_system.overheat.ground_speed_mult)
    else if(phase!=='Down'&&phase!=='LandingVent'&&phase!=='ShieldGuard')go(walk)

    const {width,depth}=balance.metadata.arena_size_m
    this.x=clamp(this.x+dx,width/2-radius)
    this.z=clamp(this.z+dz,depth/2-radius)
    push(this,towers,radius)
    if(thermal.airborne)this.fly(phase,thermal,ext.physics)
  }
  fly(phase,thermal,physics){
    // weapons.js steers a lunge. Landing recovery waits until it is over.
    if(phase==='Lunge'){this.vy=0;return}
    // Dashes and steps hold their height. Heat limits how long that lasts.
    if(phase==='BoostDash'||phase==='ChaffStep')this.vy=0
    else if(phase==='AerialAscent')this.vy=thermal.age<=1?physics.jump_initial_speed_mps:physics.ascent_speed_mps
    else this.vy-=physics.gravity_mps2/TICK_RATE
    this.y+=this.vy/TICK_RATE
    if(this.y>=physics.max_altitude_m){this.y=physics.max_altitude_m;this.vy=Math.min(0,this.vy)}
    if(this.y<=0&&this.vy<=0){
      this.y=this.vy=0
      if(phase==='Down')thermal.touchDown()
      else thermal.triggerLanding()
    }
  }
}
