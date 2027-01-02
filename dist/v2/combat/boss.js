import {TICK_RATE} from './config.js'
import {random} from './bot.js'
import {add,diff,direction,position,projectile,separation} from './ballistics.js'
import {blocked,meets,push} from './arena.js'

// Boss attacks reuse the swept collision, guard and chaff paths of standard shots.
const kinds=['fan','slam','rain','beam']
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const horizontal=(a,b)=>direction({x:b.x-a.x,y:0,z:b.z-a.z})
export function beamEnd(origin,dir,range,towers){
  const end=add(origin,dir,range)
  return add(origin,dir,range*Math.min(1,meets(origin,end,towers)))
}
export class Boss {
  constructor(config,seed,slot,z,target,level='normal',opponents=[target]){
    const base=config.boss,difficulty=base.difficulty[level]
    const ticks=sec=>Math.max(1,Math.round(sec*TICK_RATE))
    const coop=opponents.length>1
    const r=this.rules={
      ...base,collapse:coop?ticks(base.team_collapse_sec):base.collapse,
      interval:base.interval_sec.map(sec=>ticks(sec*difficulty.interval_mult*(coop?base.team_interval_mult:1))),
      attacks:Object.fromEntries(Object.entries(base.attacks).map(([id,a])=>[id,{
        ...a,warning:ticks(a.warning_sec*difficulty.warning_mult),recovery:coop?ticks(a.recovery_sec*base.team_recovery_mult):a.recovery,
        ...(id==='fan'?{count:difficulty.fan_count}:id==='rain'?{count:difficulty.rain_count}:null)
      }]))
    }
    this.opponents=opponents
    this.coop=coop
    this.fanLock=ticks(base.team_fan_lock_sec)
    this.focusCount=0
    this.warningId=0
    this.slot=slot
    this.target=target
    this.boss=true
    this.rng=random(seed)
    this.hp=this.maxHp=this.coop?r.team_max_hp:r.max_hp
    this.radius=r.radius_m
    this.mover={x:0,y:0,z,yaw:0,warp:0}
    this.hits=[]
    this.phase=1
    this.stagger=this.delay=this.collapse=this.pause=this.recovery=this.flash=this.repeats=0
    this.wait=r.interval[0]
    this.action=null
    this.flank=seed%2?1:-1
    this.bounds=config.balance.metadata.arena_size_m
    this.guardHeat=config.balance.thermal_system.shield_guard.hit_heat_max
    this.range=Math.hypot(this.bounds.width,this.bounds.depth,config.ext.physics.max_altitude_m)
  }
  // Follow a tangent until the direct path clears. Keep the chosen side
  // while circling the same tower, including a head-on approach.
  walk(target,towers){
    const p=this.mover,d=flat(p,target),step=Math.min(this.rules.walk_speed_mps/TICK_RATE,d-this.radius-target.radius)
    if(step<=0)return
    let x=(target.x-p.x)/d,z=(target.z-p.z)/d,first=Infinity,obstacle
    // Close directly when screened or near the arena boundary. Else
    // alternate diagonal approaches between attacks at the same walk speed.
    const angle=this.flank*(this.coop?this.rules.team_approach_angle_deg:this.rules.approach_angle_deg)*Math.PI/180
    if(this.wait&&d>this.rules.slam.radius_m&&!blocked(p,target,towers)&&
      Math.abs(p.x)<this.bounds.width/2-this.radius-2&&Math.abs(p.z)<this.bounds.depth/2-this.radius-2){
      const c=Math.cos(angle),s=Math.sin(angle)
      const dx=x*c-z*s
      z=x*s+z*c;x=dx
    }
    for(const t of towers){
      const a=t.x-p.x,b=t.z-p.z,along=a*x+b*z
      if(along<=0||along>=first||along>d||along>t.r+this.radius+5)continue
      if(Math.abs(a*z-b*x)<t.r+this.radius+.25){first=along;obstacle=t}
    }
    if(obstacle){
      const a=obstacle.x-p.x,b=obstacle.z-p.z,len=Math.hypot(a,b)
      if(this.tower!==obstacle)this.side=a*z-b*x<0?-1:1
      const sin=Math.min(1,(obstacle.r+this.radius+.25)/len)*this.side,cos=Math.sqrt(1-sin*sin)
      x=(a*cos-b*sin)/len;z=(b*cos+a*sin)/len
    }
    this.tower=obstacle
    const limit=(v,n)=>Math.max(this.radius-n/2,Math.min(n/2-this.radius,v))
    p.x=limit(p.x+x*step,this.bounds.width)
    p.z=limit(p.z+z*step,this.bounds.depth)
    push(p,towers,this.radius)
  }
  choose(target){
    const r=this.rules
    const options=kinds.slice(0,this.phase+1).filter(k=>
      (k!=='slam'||flat(this.mover,target)<=r.slam.radius_m)&&(k!==this.last||this.repeats<r.repeat_limit))
    if(options.length)this.begin(options[Math.floor(this.rng()*options.length)],target)
  }
  eligibleTargets(core){
    const living=this.opponents.filter(slot=>core.units[slot].hp>0)
    return this.focusCount<2||living.length<2?living:living.filter(slot=>slot!==this.lastTarget)
  }
  chooseTeam(core,eligible){
    const available=eligible.flatMap(slot=>{
      const to=core.units[slot].mover
      const attacks=kinds.slice(0,this.phase+1).filter(k=>
        (k!=='slam'||flat(this.mover,to)<=this.rules.slam.radius_m)&&(k!==this.last||this.repeats<this.rules.repeat_limit))
      return attacks.map(kind=>({slot,kind}))
    })
    if(!available.length)return
    const weight=this.rules.team_attack_weight
    const total=available.reduce((sum,pick)=>sum+weight[pick.kind],0)
    let roll=this.rng()*total
    const {slot,kind}=available.find(pick=>(roll-=weight[pick.kind])<0)
    this.target=slot
    this.focusCount=slot===this.lastTarget?this.focusCount+1:1
    this.lastTarget=slot
    this.begin(kind,core.units[slot].mover,core.time)
    core.emit('bossWarning',this,{kind,target:slot})
  }
  begin(kind,target,tick=0){
    const w=this.rules.attacks[kind]
    this.repeats=this.last===kind?this.repeats+1:1
    this.last=kind
    this.flank*=-1
    this.action={w,id:++this.warningId,tick,age:0,sent:0,aim:position(target),dir:horizontal(this.mover,target)}
  }
  advance(core){
    const p=this.mover,r=this.rules,target=core.units[this.target],to=target.mover
    this.previous=position(p)
    if(this.flash)this.flash--
    if(!this.collapse){
      if(this.delay)this.delay--
      else this.stagger=Math.max(0,this.stagger-r.decay_per_sec/TICK_RATE)
    }
    if(this.collapse||this.pause){
      if(this.collapse&&!--this.collapse)this.stagger=0
      if(this.pause)this.pause--
      return
    }
    if(this.recovery){this.recovery--;return}
    if(!this.action){
      if(this.coop){
        const eligible=this.eligibleTargets(core)
        const closest=eligible.map(slot=>core.units[slot]).sort((a,b)=>flat(a.mover,p)-flat(b.mover,p))[0]
        if(!closest)return
        this.walk({...closest.mover,radius:closest.radius},core.towers)
        p.yaw=Math.atan2(closest.mover.x-p.x,closest.mover.z-p.z)
        if(this.wait){this.wait--;return}
        this.chooseTeam(core,eligible)
      }else{
        this.walk({...to,radius:target.radius},core.towers)
        p.yaw=Math.atan2(to.x-p.x,to.z-p.z)
        if(this.wait){this.wait--;return}
        this.choose(to)
      }
      return
    }
    const a=this.action,w=a.w
    a.age++
    if(this.coop&&a.age<w.warning&&(w.id==='rain'||w.id==='fan'&&a.age<=w.warning-this.fanLock)){
      this.walk({...to,radius:target.radius},core.towers)
      p.yaw=Math.atan2(to.x-p.x,to.z-p.z)
    }
    if(this.coop&&w.id==='fan'&&a.age<=w.warning-this.fanLock){
      const ahead=(this.fanLock+flat(p,to)/w.speed_mps*TICK_RATE)*r.team_fan_lead_mult
      a.aim=add(to,diff(to,target.previous??to),ahead)
      a.dir=horizontal(p,a.aim)
    }
    if(w.id==='rain'||w.id==='beam'&&a.age<=w.warning-r.lock)a.dir=horizontal(p,to)
    if(a.age<w.warning)return
    const elapsed=a.age-w.warning
    if(w.id==='rain'){
      // The first and last launch span the full 48-tick volley.
      while(a.sent<w.count&&elapsed>=Math.round(a.sent*r.volley/Math.max(1,w.count-1))){
        this.launch(core,to,0)
        a.sent++
      }
      if(elapsed<r.volley)return
    }else if(w.id==='fan'){
      for(let i=0;i<w.count;i++)this.launch(core,a.aim,w.count===1?0:(i/(w.count-1)-.5)*w.angle_deg*Math.PI/180)
    }else if(w.id==='slam'){
      for(const slot of this.opponents){
        const u=core.units[slot],at=u.mover
        if(flat(p,at)<=w.radius_m&&at.y<w.clearance_m&&!blocked(p,at,core.towers))u.hits.push(this.hit())
      }
    }else{
      const end=beamEnd(p,a.dir,w.range_m,core.towers)
      for(const slot of this.opponents){
        const u=core.units[slot],at=u.mover,ground={...at,y:0}
        if(!blocked(p,at,core.towers)&&separation(p,end,ground,ground)<=w.width_m/2+u.radius)u.hits.push(this.hit())
      }
    }
    core.emit('bossAttack',this,w.id==='beam'?{kind:w.id,end:beamEnd(p,a.dir,w.range_m,core.towers),width:w.width_m}:{kind:w.id})
    this.action=null
    this.recovery=w.recovery
    this.wait=r.interval[this.phase-1]
  }
  hit(){
    const a=this.action.w
    const w={id:a.id,category:'boss',knockdown:a.id==='slam',projectile_count:a.count??1,guard_heat_per_use:this.guardHeat}
    return {owner:this.slot,w,damage:a.damage,stagger:0}
  }
  launch(core,to,spread){
    const a=this.action.w,hit=this.hit(),w=hit.w
    Object.assign(w,{fcs_sync_min_m:0,fcs_sync_max_m:this.range,unsync_max_range_m:this.range,
      speed_initial_mps:a.speed_mps,speed_max_mps:a.speed_mps,accel_mps2:0,
      turn_rate_deg_per_sec:a.turn_deg_per_sec??0,projectile_radius_m:0})
    const shot=projectile(w,this.mover,to,null,spread,blocked(this.mover,to,core.towers))
    core.shots.push({...shot,id:++core.serial,hit,owner:this.slot,target:this.target})
  }
  resolve(core){
    if(!this.hits.length||!this.hp)return
    const r=this.rules
    this.flash=7
    for(const hit of this.hits){
      hit.connected=true
      const mult=r.weapon_mult[hit.w.id]??1,loss=Math.min(this.hp,hit.damage*mult)
      this.hp-=loss
      core.units[hit.owner].awaken?.charge(loss,true,r.hp_dealt_per_point)
      if(!this.collapse)this.stagger=Math.min(r.stagger_threshold,this.stagger+hit.stagger*mult)
    }
    for(const hit of new Set(this.hits))core.emit('hit',this,{by:hit.owner,weapon:hit.w.id,stage:hit.stage??0})
    this.delay=r.delay
    if(!this.hp){this.action=null;core.emit('dead',this,{by:this.hits[0].owner});return}
    const phase=1+r.phase_hp_ratios.filter(x=>this.hp<=this.maxHp*x).length
    if(phase!==this.phase){
      this.phase=phase
      this.pause=r.pause
      this.interrupt()
    }
    if(!this.collapse&&this.stagger>=r.stagger_threshold){
      this.collapse=r.collapse
      this.interrupt()
    }
  }
  interrupt(){
    this.action=null
    this.recovery=0
    this.wait=this.rules.interval[this.phase-1]
  }
  telegraph(){
    const a=this.action
    if(!a)return null
    return {id:a.id,kind:a.w.id,dir:a.dir,target:this.target,fireAt:a.tick+a.w.warning}
  }
  snapshot(){
    const a=this.action,r=this.rules,last=r.attacks[this.last]
    return {...this.mover,slot:this.slot,target:this.target,boss:true,height:r.height_m,radius:this.radius,
      hp:this.hp,maxHp:this.maxHp,stagger:this.stagger,phase:this.phase,collapse:this.collapse,pause:this.pause,flash:this.flash,
      state:this.collapse?'Collapse':'WalkIdle',attack:null,
      release:this.recovery?{kind:this.last,age:last.recovery-this.recovery}:null,
      warning:a&&{kind:a.w.id,duration:a.w.warning,dir:{...a.dir},left:Math.max(0,a.w.warning-a.age),
        locked:a.w.id==='beam'&&a.age>=a.w.warning-r.lock}}
  }
}
