import {TICK_RATE} from './config.js'
import {add,diff,direction,length,projectile,synced,turn,separation} from './ballistics.js'

const blade='pile_bunker_blade'
export class Weapons {
  constructor(config,id){
    this.id=id
    this.ammo=config.weapons[id].magazine
    this.reload=0
    this.cooldown={fire:0,melee:0}
    this.attack=null
  }
  get lunging(){return !!this.attack?.melee&&this.attack.age<this.attack.travel}
  tick(config){
    for(const kind of ['fire','melee'])if(this.cooldown[kind])this.cooldown[kind]--
    if(this.reload&&!--this.reload)this.ammo=config.weapons[this.id].magazine
  }
  start(kind,u,target,config){
    const t=u.thermal,melee=kind==='melee'
    if(this.attack||this.cooldown[kind]||!target?.hp||(!melee&&!this.ammo))return false
    if(!t.free&&t.state!=='BoostDash'&&t.state!=='AerialAscent')return false
    const w=config.weapons[melee?blade:this.id],red=config.balance.redline_system
    const hit={w,damage:w.damage*(t.isRedline?(melee?red.melee_damage_mult:red.ranged_damage_mult):1),
      stagger:w.stagger*(t.isRedline?red.stagger_mult:1)}
    this.cooldown[kind]=w.ticks.cooldown
    t.addHeat(w.heat_per_use,'action')
    if(t.isOverheated)return true
    const aim=diff(target.mover,u.mover)
    const sync=melee&&synced(w,length(aim))
    this.attack={hit,melee,age:0,sent:0,dir:direction(aim),track:sync,
      travel:sync?config.ticks.syncLungeMax:w.ticks.windup+w.ticks.active}
    if(melee)t.rest()
    else if(!--this.ammo)this.reload=w.ticks.reload
    return true
  }
  advance(u,target,core,owner){
    const a=this.attack
    if(!a)return
    if(u.thermal.isOverheated){this.attack=null;return}
    const w=a.hit.w,{windup,active,recovery}=w.ticks
    const age=a.age++
    if(a.melee){
      if(age<a.travel){
        if(target.cuttingHoming)a.track=false
        const offset=diff(target.mover,u.mover)
        if(a.track)a.dir=turn(a.dir,direction(offset),w.turn_rate_deg_per_sec*Math.PI/180/TICK_RATE)
        const old=u.mover,end=add(old,a.dir,Math.min(w.speed_initial_mps/TICK_RATE,Math.max(0,length(offset)-1.5)))
        const {width,depth}=core.config.balance.metadata.arena_size_m,r=core.config.ext.physics.unit_radius_m
        for(const [axis,limit] of [['x',width/2-r],['z',depth/2-r]])
          end[axis]=Math.max(-limit,Math.min(limit,end[axis]))
        end.y=Math.min(core.config.ext.physics.max_altitude_m,Math.max(0,end.y))
        if(age>=windup&&separation(old,end,target.previous,target.mover)<=r+w.projectile_radius_m){
          target.hits.push(a.hit)
          a.travel=a.age
        }
        Object.assign(old,end,{yaw:Math.atan2(a.dir.x,a.dir.z)})
        if(end.y>0&&u.thermal.free){u.thermal.airborne=true;u.thermal.rest()}
      }
      if(a.age>=a.travel+recovery)this.attack=null
      return
    }
    if(age>=windup&&age<windup+active){
      const count=w.projectile_count,velocity=diff(target.mover,target.previous)
      const speed=add({x:0,y:0,z:0},velocity,TICK_RATE)
      while(a.sent<count&&Math.floor(a.sent*active/count)<=age-windup){
        const spread=count===1?0:(a.sent/(count-1)-.5)*w.spread_full_angle_deg*Math.PI/180
        const b=projectile(w,u.mover,target.mover,speed,spread)
        core.shots.push({...b,owner,target:target.slot,id:++core.serial,hit:a.hit})
        a.sent++
      }
    }
    if(a.age>=windup+active+recovery)this.attack=null
  }
}
