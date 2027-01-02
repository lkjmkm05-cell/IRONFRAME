// Plays one seat with the same commands a person has. Level and style change
// only when it notices things and what it decides, never the unit itself.
import {blocked,meets} from './arena.js'
import {diff,length} from './ballistics.js'
import {TICK_RATE} from './config.js'

// Seeded, so the same seed and inputs always give the same match.
export function random(seed){
  let a=seed>>>0
  return ()=>{
    a=a+0x6d2b79f5>>>0
    let t=Math.imul(a^a>>>15,1|a)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}
const open=s=>s.state==='LandingVent'||s.state==='OverheatShutdown'||s.stun>0

export class Bot {
  constructor(slot,level,style,seed){
    Object.assign(this,{slot,level,style,rng:random(seed*31+slot*7919),noticed:new WeakMap(),
      side:0,flip:0,next:0,hideEnd:0,hideAgain:0,linked:0,follow:0,around:null})
    // Nobody is shot in the first second of a match.
    this.next=60+Math.floor(this.rng()*45)
  }
  command(core){
    const {level}=this,now=core.time,u=core.units[this.slot],me=u.mover
    const foe=core.seen(u.target,level.reaction)
    const to=diff(foe,me),r=length(to),t=u.thermal,{weapon}=u
    if(now>=this.flip){
      this.side=this.rng()<.5?-1:1
      // Two bots can chase each other around one tower for ever. Now and then
      // each turns back or leaves the tower instead.
      this.leave=this.rng()<.45
      if(core.hiddenFor(this.slot,u.target)>=90&&this.around)this.around.side=this.side
      this.flip=now+Math.round(level.weave*(.6+.8*this.rng()))
    }
    const hidden=core.hiddenFor(this.slot,u.target)
    // Seven seconds without a hit on either side: stop waiting and close in.
    const health=u.hp+core.units[u.target].hp+1e4*u.target
    if(health!==this.health){this.health=health;this.quiet=now}
    this.press=now-this.quiet>=420
    const move=this.walk(core,u,foe,to,r,hidden)
    const out={x:move.x,z:move.z}
    if(u.stun||u.down||t.isOverheated)return out
    const evasive=core.boss?.coop&&this.bossEvasion(core,u,foe)
    if(evasive)return evasive
    const danger=this.defend(core,u,foe,r)
    if(danger){
      if(danger.guard)out.guard=true
      else Object.assign(out,danger.way,{pressed:['step']})
      return out
    }
    const strike=this.strike(core,u,foe,to,r,hidden)
    if(strike)return {...out,...strike}
    // Dash only across ground worth the heat.
    const idle=!weapon.attack&&(t.free||t.state==='BoostDash')
    if(move.far&&idle&&t.heat<(t.state==='BoostDash'?level.heat_limit+8:level.heat_limit)){
      out.boost=true
      if(t.free)out.pressed=['boost']
    }
    return out
  }
  bossEvasion(core,u,foe){
    const cue=foe.telegraph
    if(!cue)return null
    const me=u.mover,thermal=u.thermal,rules=core.boss.rules
    const distance=Math.hypot(me.x-foe.x,me.z-foe.z)||1
    const away={x:(me.x-foe.x)/distance,z:(me.z-foe.z)/distance}
    const until=cue.fireAt-core.time
    const clear=(v,reach)=>{
      const end={x:me.x+v.x*reach,z:me.z+v.z*reach}
      const bounds=core.config.balance.metadata.arena_size_m
      return Math.abs(end.x)<=bounds.width/2-u.radius&&Math.abs(end.z)<=bounds.depth/2-u.radius&&
        meets(me,end,core.towers,u.radius)===Infinity
    }
    const across=(dir,reach)=>{
      const offset=(me.x-foe.x)*-dir.z+(me.z-foe.z)*dir.x
      const side=Math.abs(offset)>.1?Math.sign(offset):this.side
      const v={x:-dir.z*side,z:dir.x*side}
      return clear(v,reach)?v:{x:-v.x,z:-v.z}
    }
    if(cue.kind==='slam'){
      if(until<0||distance>rules.slam.radius_m+1||blocked(foe,me,core.towers))return null
      if(thermal.state==='AerialAscent')return {boost:true}
      const run=distance+Math.max(0,until-4)*core.config.balance.base_movement.boost_dash_speed_mps/TICK_RATE>rules.slam.radius_m+1
      if(run&&clear(away,rules.slam.radius_m+2-distance)&&thermal.heat<75)
        return {...away,boost:true,pressed:['boost']}
      if(thermal.free||thermal.state==='ShieldGuard')return {boost:true,pressed:['boost']}
      return away
    }
    if(cue.kind==='beam'){
      if(until<0||blocked(foe,me,core.towers))return null
      const dir=cue.target===this.slot?away:cue.dir
      return across(dir,rules.beam.width_m/2+u.radius+1)
    }
    if(cue.target!==this.slot)return null
    if(cue.kind==='fan'){
      if(until+distance/rules.fan.speed_mps*TICK_RATE<0||blocked(foe,me,core.towers))return null
      return across(cue.dir,Math.min(12,3+distance*.17))
    }
    // Move back during the launch so the later missiles can be cut together.
    const afterVolley=until+rules.volley
    if(afterVolley>=0)return clear(away,6)?away:across(away,6)
    if(this.steppedFor===cue.id)return null
    if(thermal.state==='ChaffStep'){this.steppedFor=cue.id;return null}
    return {...across(away,core.config.ext.chaff_step.distance_m),pressed:['step']}
  }
  walk(core,u,foe,to,r,hidden){
    const {style}=this,me=u.mover,flat=Math.hypot(to.x,to.z)||1
    const shelter=this.shelter(core,u,foe)
    if(shelter){
      const x=shelter.x-me.x,z=shelter.z-me.z,d=Math.hypot(x,z)
      if(d<1)return {x:0,z:0}
      return {...this.steer(core,me,x/d,z/d,d),far:d>10}
    }
    const base=this.press?10:style.near_m
    const near=foe.guarded?Math.max(base,40):base,far=this.press&&!foe.guarded?25:Math.max(style.far_m,near+20)
    let ahead=r>far?1:r<near?-1:0
    if(hidden>=30){
      const tower=this.leave&&this.nearest(core,me,12)
      if(tower){
        const a=me.x-tower.x,b=me.z-tower.z,d=Math.hypot(a,b)
        return {...this.steer(core,me,(a-this.side*b)/d/1.42,(b+this.side*a)/d/1.42,14),far:false}
      }
      ahead=1
    }
    const side=this.side*(ahead?.35:1)
    let x=(ahead*to.x-side*to.z)/flat,z=(ahead*to.z+side*to.x)/flat
    // Turn back before the outer wall.
    const {width,depth}=core.config.balance.metadata.arena_size_m
    if(Math.abs(me.x)>width/2-10)x-=Math.sign(me.x)*1.2
    if(Math.abs(me.z)>depth/2-10)z-=Math.sign(me.z)*1.2
    const n=Math.hypot(x,z)||1
    return {...this.steer(core,me,x/n,z/n,ahead>0?flat:40),far:ahead>0?r>far+8||hidden>=30:ahead<0&&r<near*.8}
  }
  // Follows the edge of a tower in the way, and keeps to the side it chose.
  steer(core,me,x,z,reach){
    let best=null,close=Infinity
    for(const tower of core.towers){
      const a=tower.x-me.x,b=tower.z-me.z,along=a*x+b*z
      if(along<=0||along-tower.r>Math.min(reach,14)||along>=close)continue
      if(Math.abs(a*z-b*x)<tower.r+2){best=tower;close=along}
    }
    if(!best){this.around=null;return {x,z}}
    const a=best.x-me.x,b=best.z-me.z,d=Math.hypot(a,b)
    if(this.around?.tower!==best)this.around={tower:best,side:a*z-b*x<0?-1:1}
    const s=this.around.side,angle=Math.asin(Math.min(1,(best.r+2)/d)),c=Math.cos(angle),n=s*Math.sin(angle)
    return {x:(a*c+b*n)/d,z:(b*c-a*n)/d}
  }
  nearest(core,me,close){
    let best=null
    for(const t of core.towers){
      const d=Math.hypot(t.x-me.x,t.z-me.z)-t.r
      if(d<close){best=t;close=d}
    }
    return best
  }
  shelter(core,u,foe){
    const {level}=this,now=core.time
    if(level.hide==='never'||this.press||!core.towers.length)return null
    const danger=level.hide==='danger'&&(u.thermal.heat>=85||u.thermal.isOverheated||u.hp<u.maxHp*.3)
    if(!danger&&u.weapon.reload<45){this.hideEnd=0;return null}
    if(now>=this.hideEnd){
      if(now<this.hideAgain)return null
      this.hideEnd=now+180
      this.hideAgain=now+480
    }
    const best=this.nearest(core,u.mover,32)
    if(!best)return null
    const x=best.x-foe.x,z=best.z-foe.z,d=Math.hypot(x,z)||1,k=(best.r+2.2)/d
    return {x:best.x+x*k,z:best.z+z*k}
  }
  // Each attack is noticed late and judged once.
  defend(core,u,foe,r){
    const me=u.mover,{level}=this,now=core.time
    let guard=false,way=null
    const judge=(hit,eta,x,z)=>{
      let seen=this.noticed.get(hit)
      if(!seen)this.noticed.set(hit,seen={at:now})
      if(now-seen.at<level.reaction)return
      if(!seen.plan){
        const cool=u.thermal.heat+18*u.thermal.frame.heat_gain_mult<92
        seen.plan=this.rng()<level.dodge&&cool&&eta>=2?'step':this.rng()<level.guard?'guard':'none'
      }
      if(seen.plan==='guard'&&eta<14)guard=true
      if(seen.plan==='step'&&eta<16&&!u.thermal.homingCutTicks&&u.thermal.state!=='ChaffStep'){
        seen.plan='done'
        // Step across the line of fire, away from any tower beside us.
        const n=Math.hypot(x,z)||1,a={x:-z/n*this.side,z:x/n*this.side}
        const free=meets(me,{x:me.x+a.x*8,z:me.z+a.z*8},core.towers,1)===Infinity
        way=free?a:{x:-a.x,z:-a.z}
      }
    }
    for(const b of core.shots){
      if(b.target!==this.slot)continue
      const v=diff(me,b.p),d=length(v),along=v.x*b.dir.x+v.y*b.dir.y+v.z*b.dir.z
      if(along<=0||!b.guided&&Math.sqrt(Math.max(0,d*d-along*along))>3)continue
      judge(b.hit,d/b.speed*TICK_RATE,b.dir.x,b.dir.z)
    }
    // foe is already the delayed view, so a lunge needs no second delay.
    if(foe.lunge&&r<30){
      if(!this.noticed.has(foe.lunge))this.noticed.set(foe.lunge,{at:-Infinity})
      judge(foe.lunge,(r-2.5)/38*TICK_RATE,foe.x-me.x,foe.z-me.z)
    }
    return guard?{guard}:way?{way}:null
  }
  strike(core,u,foe,to,r,hidden){
    const {level,style}=this,{weapon}=u,now=core.time,t=u.thermal
    if(weapon.chained&&!foe.guarded){
      const {stage}=weapon.attack
      if(stage===1&&level.step_link&&t.heat<50&&now>=this.linked){
        this.linked=now+120
        this.follow=now+26
        const n=Math.hypot(to.x,to.z)||1
        return {x:to.x/n,z:to.z/n,pressed:['step']}
      }
      return stage<level.combo?{pressed:['melee']}:null
    }
    if(now<this.follow)return t.free&&!weapon.attack?{pressed:['melee']}:{x:0,z:0}
    if(hidden||foe.guarded||weapon.attack||!t.free&&t.state!=='BoostDash')return null
    const chance=level.punish&&open(foe)
    if(now<this.next&&!chance)return null
    const gun=core.config.weapons[weapon.id]
    let kind=null
    if(r<(chance?32:style.melee_m)&&!weapon.cooldown.melee)kind='melee'
    else if(weapon.ammo&&!weapon.cooldown.fire&&r<=gun.unsync_max_range_m)kind='fire'
    if(!kind)return null
    const wait=core.config.weapons[weapon.id].ticks.cooldown
    this.next=now+Math.round(wait*level.fire_gap_mult*style.pace[level.id]*(.85+this.rng()*.3))
    return {pressed:[kind]}
  }
}
export function practiceCommand(core,i){
  const bot=core.bots[i],u=core.units[i],command=bot.command(core)
  if(u.awaken?.wants(u,bot.level))return {...command,pressed:[...(command.pressed??[]),'awaken']}
  return command
}
