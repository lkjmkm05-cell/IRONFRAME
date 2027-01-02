import {TICK_RATE} from './config.js'
import {blocked,push} from './arena.js'
import {add,diff,direction,length,projectile,synced,turn,separation} from './ballistics.js'

export class Weapons {
  constructor(config,id){
    this.id=id
    this.ammo=config.weapons[id].magazine
    this.reload=0
    this.cooldown={fire:0,melee:0}
    this.attack=null
  }
  get lunging(){return !!this.attack?.melee&&this.attack.age<this.attack.travel}
  // Ticks since a strike that hurt its target, or 0 when nothing can follow it.
  get chained(){
    const a=this.attack
    return a?.melee&&a.hit.connected&&a.age>=a.travel?a.age-a.travel+1:0
  }
  tick(config){
    for(const kind of ['fire','melee'])if(this.cooldown[kind])this.cooldown[kind]--
    if(this.reload&&!--this.reload)this.ammo=config.weapons[this.id].magazine
  }
  start(kind,u,target,config,towers=[]){
    const t=u.thermal,melee=kind==='melee'
    const since=this.chained,{chainMin,chainMax,syncLungeMax}=config.ticks
    const stage=melee&&since>=chainMin&&since<=chainMax&&this.attack.stage<config.strikes.length?this.attack.stage+1:1
    if(stage===1&&(this.attack||this.cooldown[kind])||!target?.hp||(!melee&&!this.ammo))return false
    if(!t.free&&t.state!=='BoostDash'&&t.state!=='AerialAscent')return false
    const w=melee?config.strikes[stage-1]:config.weapons[this.id],red=config.balance.redline_system
    const hit={w,owner:u.slot,stage:melee?stage:0,damage:w.damage*(t.isRedline?(melee?red.melee_damage_mult:red.ranged_damage_mult):1),
      stagger:w.stagger*(t.isRedline?red.stagger_mult:1)}
    this.cooldown[kind]=w.ticks.cooldown
    u.rise=0
    this.attack=null
    t.addHeat(w.heat_per_use,'action')
    if(t.isOverheated)return true
    const aim=diff(target.mover,u.mover)
    const track=melee&&synced(w,length(aim))&&!blocked(u.mover,target.mover,towers)
    this.attack={hit,melee,stage,age:0,sent:0,dir:direction(aim),track,
      travel:track&&stage===1?syncLungeMax:w.ticks.windup+w.ticks.active}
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
        push(end,core.towers,r)
        end.y=Math.min(core.config.ext.physics.max_altitude_m,Math.max(0,end.y))
        if(age>=windup&&separation(old,end,target.previous,target.mover)<=r+w.projectile_radius_m&&!blocked(end,target.mover,core.towers)){
          target.hits.push(a.hit)
          a.travel=a.age
          // A long lunge outlasts its cooldown. Without this, a fresh strike
          // would reach a target that is still held by the last one.
          this.cooldown.melee=Math.max(this.cooldown.melee,core.config.ticks.hitstun)
        }
        Object.assign(old,end,{yaw:Math.atan2(a.dir.x,a.dir.z)})
        if(end.y>0&&u.thermal.free){u.thermal.airborne=true;u.thermal.rest()}
      }
      if(a.age>=a.travel+recovery)this.attack=null
      return
    }
    if(age>=windup&&age<windup+active){
      const count=w.projectile_count,velocity=diff(target.mover,target.previous)
      const hidden=blocked(u.mover,target.mover,core.towers)
      const speed=add({x:0,y:0,z:0},velocity,TICK_RATE)
      while(a.sent<count&&Math.floor(a.sent*active/count)<=age-windup){
        const spread=count===1?0:(a.sent/(count-1)-.5)*w.spread_full_angle_deg*Math.PI/180
        const b=projectile(w,u.mover,target.mover,speed,spread,hidden)
        core.shots.push({...b,owner,target:target.slot,id:++core.serial,hit:a.hit})
        a.sent++
      }
    }
    if(a.age>=windup+active+recovery)this.attack=null
  }
}
