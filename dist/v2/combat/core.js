// Deterministic match state. One call to tick() is one sixtieth of a second,
// so nothing here receives elapsed time.
import {Boss} from './boss.js'
import {Awakening} from './awaken.js'
import {Supply} from './supply.js'
import {Bot,practiceCommand} from './bot.js'
import {Weapons} from './weapons.js'
import {damage,decay} from './damage.js'
import {blocked} from './arena.js'
import {position,fly,diff,length,synced} from './ballistics.js'
import {ThermalUnit} from './thermal.js'
import {Mover} from './movement.js'
import {InputBuffer} from './input-buffer.js'

const axis=v=>Number.isFinite(v)?v:0
// A target out of sight this long is passed over for one in the open.
export const veiled=30
const detour=40
const timed=['LandingVent','OverheatShutdown','ChaffStep']

function readStick(command){
  let x=axis(command.x),z=axis(command.z),length=Math.hypot(x,z)
  if(length<=.09)return null
  if(length>1){x/=length;z/=length;length=1}
  return {x,z,length}
}

class Fighter {
  constructor(config,frame,weapon,z){
    this.hp=this.maxHp=config.frames[frame].max_hp??Math.floor(config.frames.medium_standard.max_hp*config.ext.supply.stripped_hp_ratio)
    this.stagger=this.delay=this.stun=this.flash=0
    this.chain=this.down=this.rise=0
    this.weapon=new Weapons(config,weapon)
    this.hits=[]
    this.shield=0
    this.thermal=new ThermalUnit(config,frame)
    this.radius=config.ext.physics.unit_radius_m
    this.mover=new Mover()
    this.mover.z=z
    this.buffer=new InputBuffer()
    this.cuttingHoming=false
  }
  get guarded(){return !!(this.shield||this.down||this.rise)}
  move(command,target,config,towers){
    const {thermal,mover,buffer,weapon}=this
    thermal.config=config
    this.previous=position(mover)
    decay(this,config)
    if(!this.hp)return
    weapon.tick(config)
    const locked=this.stun>0||this.down>0
    if(this.stun)this.stun--
    if(!locked)this.chain=0
    const stick=locked?null:readStick(command)
    for(const kind of command.pressed||[])
      if(['boost','step','fire','melee'].includes(kind))buffer.press(kind,config.ticks.inputBuffer)

    thermal.release(command)
    if(!locked&&!weapon.attack&&command.guard&&thermal.state!=='ShieldGuard')thermal.startGuard()
    const started=buffer.consume(kind=>{
      if(locked)return false
      if(kind==='fire'||kind==='melee')return weapon.start(kind,this,target,config,towers)
      // Steps and dashes break off an attack. Climbing leaves a shot running.
      const cancel=!!weapon.attack&&(kind==='step'||!!stick)
      if(weapon.attack?.melee&&(!cancel||thermal.airborne&&mover.y<=0))return false
      const ok=kind==='step'?thermal.startStep(cancel):stick?thermal.startDash(cancel):thermal.startAscent()
      if(ok&&cancel){
        // Stepping out of a strike that landed allows a new chain at once.
        if(kind==='step'&&weapon.chained)weapon.cooldown.melee=0
        weapon.attack=null
      }
      return ok
    })
    if(started==='boost'||started==='step')mover.aim(started,stick,config)

    // A timed state still owns the tick on which it runs out.
    const before=thermal.state
    this.cuttingHoming=thermal.homingCutTicks>0
    thermal.tick()
    mover.advance(this.down?'Down':weapon.lunging?'Lunge':timed.includes(before)?before:thermal.state,thermal,weapon.attack?.melee?null:stick,config,towers,this.radius)
  }
  snapshot(){
    const {x,y,z,yaw,warp}=this.mover,t=this.thermal
    const {hp,maxHp,stagger,stun,flash,weapon}=this,a=weapon.attack
    return {...(this.awaken&&{awakening:this.awaken.snapshot()}),sortie:this.sortie,shield:this.shield,down:this.down,rise:this.rise,slot:this.slot,hp,maxHp,stagger,stun,flash,ammo:weapon.ammo,reload:weapon.reload,cooldown:weapon.cooldown.fire,
      melee:!!a?.melee,attack:a&&{melee:a.melee,stage:a.stage,recovery:a.hit.w.ticks.recovery,age:a.age,travel:a.travel,windup:a.hit.w.ticks.windup},target:this.target,x,y,z,yaw,warp,frame:t.frameId,state:t.state,stateTicks:t.stateTicks,heat:t.heat,
      redline:t.isRedline,guarding:t.isGuarding,cuttingHoming:this.cuttingHoming}
  }
}

export class CombatCore {
  constructor(config,{frame='medium_standard',weapon='standard_rifle',distance=0,enemyWeapon='standard_rifle',
    boss=false,teamSize=boss?1:0,enemyFrame='medium_standard',allyFrame='medium_standard',rivalFrame='medium_standard',lineup,arena=null,level='normal',styles=[],seed=1,awakening=config.awakening.enabled}={}){
    if(boss&&teamSize===0)throw new RangeError('Boss requires a match')
    if(![0,1,2].includes(teamSize))throw new RangeError('Invalid team size')
    if(arena&&!config.arenas[arena])throw new RangeError('Invalid arena')
    if(!config.levels[level]||styles.some(s=>s&&!config.styles[s]))throw new RangeError('Invalid bot')
    this.config=config
    // The ground stays as it was at the start, even after a reload.
    this.arena=arena?config.arenas[arena]:null
    this.towers=this.arena?.towers??[]
    this.time=this.serial=0
    this.result=null
    this.shots=[]
    // What happened on the latest tick, for sound and effects. Nothing in the
    // simulation reads this back, so it stays out of snapshot().
    this.events=[]
    // lineup is the player's first, second and reserve robot. The reserve has no
    // frame of its own. Without a lineup the same robot returns every time.
    if(lineup&&lineup.length!==3)throw new RangeError('Invalid lineup')
    lineup??=[{frame,weapon}]
    const frames=[lineup[0].frame,enemyFrame,allyFrame,rivalFrame].slice(0,teamSize*2||(distance?2:1))
    const gap=distance|| (teamSize?60:0)
    if(boss){
      frames[1]=null
      if(teamSize===2)frames.length=3
    }
    const teams=[[0,2],[1,3]].map(ids=>ids.filter(i=>i<frames.length))
    this.teams=teams
    this.slots=frames.map((frame,i)=>({
      team:teams[0].includes(i)?0:1,frame,weapons:i?[styles[i]?config.styles[styles[i]].weapon:i===1?enemyWeapon:'standard_rifle']:lineup.map(r=>r.weapon),
      x:teamSize===2?(frame===null?0:i<2?-18:18):0,z:i%2?-gap/2:gap/2}))
    for(const slot of this.slots)slot.targets=teams[1-slot.team]
    this.supply=teamSize?new Supply(config,[lineup.slice(0,2).map(r=>r.frame),...frames.slice(1)],this.slots.map(s=>s.team)):null
    if(boss)this.boss=new Boss(config,seed,1,this.slots[1].z,0,level,teams[0])
    if(awakening)for(const [i,slot] of this.slots.entries()){
      if(slot.frame)slot.awaken=new Awakening(config.awakening,!teamSize&&!i)
    }
    this.units=this.slots.map((_,i)=>this.spawn(i,0))
    // The chosen level is for opponents. Allies always play at the normal one.
    this.bots=this.slots.map((s,i)=>!s.frame?null:new Bot(i,config.levels[this.slots[i].team?level:'normal'],config.styles[styles[i]]??config.ext.bots.styles[0],seed))
    this.past=[]
    this.remember()
    // Ticks for which each pair of opponents has had a tower in between.
    this.veil=new Map()
    this.look()
  }
  spawn(i,warp){
    const {frame,weapons,x,z}=this.slots[i],sortie=Math.min(warp,2)
    if(frame===null)return this.boss
    const next=warp?this.supply.spawn(this.config,i):null
    const u=new Fighter(this.config,next?.frame??frame,weapons[sortie]??weapons[0],z)
    u.awaken=u.thermal.awaken=this.slots[i].awaken
    u.slot=i
    u.sortie=sortie
    const {team,targets}=this.slots[i]
    u.target=targets[this.teams[team].indexOf(i)]??targets[0]??1
    u.mover.x=x
    u.mover.warp=warp
    if(next){
      u.hp=u.maxHp=next.hp
      u.shield=this.config.ticks.respawnInvuln
    }
    return u
  }
  get player(){return this.units[0]}
  get enemy(){return this.units[this.player.target]}
  get thermal(){return this.player.thermal}
  get mover(){return this.player.mover}
  get buffer(){return this.player.buffer}
  look(){
    if(!this.towers.length)return
    for(const i of this.teams[0])for(const j of this.teams[1]){
      const duration=blocked(this.units[i].mover,this.units[j].mover,this.towers)?this.hiddenFor(i,j)+1:0
      this.veil.set(i*this.slots.length+j,duration)
      this.veil.set(j*this.slots.length+i,duration)
    }
  }
  // What bots may know: how unit j looked some ticks ago.
  remember(){
    this.past.push(this.units.map(u=>{
      const a=u.weapon?.attack
      return {...position(u.mover),guarded:u.guarded,stun:u.stun,state:u.thermal?.state,lunge:a?.melee&&a.age<a.travel?a.hit:null,
        ...(u.boss&&this.teams[0].length===2?{telegraph:u.telegraph()}:null)}
    }))
    if(this.past.length>61)this.past.shift()
  }
  seen(j,ago){return this.past[Math.max(0,this.past.length-1-ago)][j]}
  hiddenFor(i,j){return this.veil.get(i*this.slots.length+j)??0}
  useConfig(config){this.pending=config}
  settle(){
    const dead=[]
    this.units.forEach((u,i)=>{if(!u.hp)dead.push(i)})
    if(!dead.length)return
    this.result=this.supply.settle(dead)
    if(this.result)return
    // Shots aimed at a previous life must never follow the replacement.
    this.shots=this.shots.filter(b=>!dead.includes(b.target))
    for(const u of this.units)if(dead.includes(u.target)){
      if(u.boss)u.interrupt()
      else u.weapon.attack=null
    }
    for(const i of dead)this.units[i]=this.spawn(i,this.units[i].mover.warp+1)
  }
  retarget(){
    for(const u of this.units){
      if(u.boss||u.weapon.attack)continue
      const score=v=>length(diff(u.mover,v.mover))+(v.guarded?400:0)+(this.hiddenFor(u.slot,v.slot)>=veiled?detour:0)
      for(const other of this.slots[u.slot].targets)
        if(other!==u.target&&score(this.units[other])+6<score(this.units[u.target]))u.target=other
    }
  }
  emit(type,u,more){
    const {x,y,z}=u.mover
    this.events.push({type,tick:this.time,slot:u.slot,...more,x,y,z})
  }
  // Actions and heat states that began on this tick.
  changes(before){
    for(const [i,{state,airborne,redline}] of before.entries()){
      const u=this.units[i],t=u.thermal
      if(u.boss)continue
      u.awaken?.finishTick(u)
      if(!u.hp)continue
      if(t.state!==state){
        if(t.state==='BoostDash'||t.state==='AerialAscent')this.emit('boost',u)
        else if(t.state==='ChaffStep')this.emit('step',u)
        else if(t.isOverheated)this.emit('overheat',u)
      }
      if(airborne&&!t.airborne)this.emit('land',u)
      if(!redline&&t.isRedline)this.emit('redline',u)
    }
  }
  // One attack is one event per tick, however many of its projectiles land.
  resolve(u,config){
    const alive=u.hp,{stun,down}=u,guard=u.thermal.isGuarding
    damage(u,u.hits,config,this.units)
    if(!alive)return
    let by
    for(const hit of new Set(u.hits)){
      by=hit.owner
      this.emit(guard?'guard':'hit',u,{by,weapon:hit.w.id,stage:hit.stage??0})
    }
    if(!u.hp)this.emit('dead',u,{by,stage:[...u.hits].at(-1)?.stage??0})
    else if(u.down&&!down)this.emit('down',u,{by})
    else if(u.stun>stun)this.emit('stun',u,{by})
  }
  tick(command={},other){
    this.events=[]
    if(this.result)return
    if(this.pending){this.config=this.pending;this.pending=null}
    const config=this.config
    this.time++
    const commands=[command,other]
    const before=this.units.map(u=>u.boss?{}:{state:u.thermal.state,airborne:u.thermal.airborne,redline:u.thermal.isRedline})
    if(this.supply)this.remember()
    const inputs=this.units.map((u,i)=>u.boss?null:commands[i]??(this.supply?practiceCommand(this,i):{}))
    this.units.forEach((u,i)=>{
      if(u.boss)return
      if(inputs[i].pressed?.includes('awaken')&&u.awaken?.start(u,config))this.emit('awaken',u)
      u.move(inputs[i],this.units[u.target],config,this.towers)
    })
    if(!this.enemy)return this.changes(before)
    this.boss?.advance(this)
    for(const [i,u] of this.units.entries()){
      if(u.boss)continue
      const sent=this.shots.length
      u.weapon.advance(u,this.units[u.target],this,i)
      if(this.shots.length>sent)this.emit('fire',u,{weapon:u.weapon.id})
    }
    this.shots=this.shots.filter(b=>{
      const target=this.units[b.target]
      const miss=fly(b,target.previous,target.mover,target.cuttingHoming,this.towers)
      if(miss<=target.radius+b.w.projectile_radius_m){
        target.hits.push(b.hit)
        return false
      }
      if(b.wall)this.events.push({type:'block',tick:this.time,slot:b.owner,weapon:b.w.id,...b.p})
      return b.left>0
    })
    for(const u of this.units){
      if(u.boss)u.resolve(this)
      else if(u.shield)u.shield--
      else if(u.down){
        // Lying still is counted from the tick that meets the ground.
        if(!u.thermal.airborne&&!--u.down)u.rise=config.ticks.rise
      }else if(u.rise)u.rise--
      else this.resolve(u,config)
      u.hits.length=0
    }
    this.changes(before)
    if(this.supply)this.settle()
    this.look()
    if(!this.result&&this.teams.some(t=>t.length>1))this.retarget()
  }
  snapshot(){
    const unit=this.player.snapshot(),enemy=this.enemy?.snapshot()
    const range=enemy?length(diff(enemy,unit)):0
    const others=this.units.filter(u=>u!==this.player&&u!==this.enemy).map(u=>u.snapshot())
    return {tick:this.time,unit,enemy,others,range,hidden:!!enemy&&this.hiddenFor(0,enemy.slot)>0,sync:synced(this.config.weapons[this.player.weapon.id],range)&&!(enemy&&this.hiddenFor(0,enemy.slot)),
      supply:this.supply?.display(),result:this.result,
      shots:this.shots.map(b=>({...b.p,id:b.id,owner:b.owner,target:b.target,dir:{...b.dir},weapon:b.w.id}))}
  }
}
