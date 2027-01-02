// Deterministic match state. One call to tick() is one sixtieth of a second,
import {Weapons} from './weapons.js'
import {damage,decay} from './damage.js'
import {position,fly,diff,length,synced} from './ballistics.js'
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

class Fighter {
  constructor(config,frame,weapon,z){
    this.hp=this.maxHp=config.frames[frame].max_hp??Math.round(config.frames.medium_standard.max_hp*config.ext.supply.stripped_hp_ratio)
    this.stagger=this.delay=this.stun=this.flash=0
    this.weapon=new Weapons(config,weapon)
    this.hits=[]
    this.thermal=new ThermalUnit(config,frame)
    this.mover=new Mover()
    this.mover.z=z
    this.buffer=new InputBuffer()
    this.cuttingHoming=false
  }
  move(command,target,config){
    const {thermal,mover,buffer,weapon}=this
    thermal.config=config
    this.previous=position(mover)
    decay(this,config)
    if(!this.hp)return
    weapon.tick(config)
    const locked=this.stun>0
    if(locked)this.stun--
    const stick=locked||weapon.attack?.melee?null:readStick(command)
    for(const kind of command.pressed||[])
      if(['boost','step','fire','melee'].includes(kind))buffer.press(kind,config.ticks.inputBuffer)

    thermal.release(command)
    if(!locked&&!weapon.attack&&command.guard&&thermal.state!=='ShieldGuard')thermal.startGuard()
    const started=buffer.consume(kind=>{
      if(locked)return false
      if(kind==='fire'||kind==='melee')return weapon.start(kind,this,target,config)
      if(weapon.attack?.melee)return false
      return kind==='step'?thermal.startStep():stick?thermal.startDash():thermal.startAscent()
    })
    if(started==='boost'||started==='step')mover.aim(started,stick,config)

    // A timed state still owns the tick on which it runs out.
    const before=thermal.state
    this.cuttingHoming=thermal.homingCutTicks>0
    thermal.tick()
    mover.advance(timed.includes(before)?before:thermal.state,thermal,weapon.attack?.melee?null:stick,config)
  }
  snapshot(){
    const {x,y,z,yaw,warp}=this.mover,t=this.thermal
    const {hp,maxHp,stagger,stun,flash,weapon}=this
    return {hp,maxHp,stagger,stun,flash,ammo:weapon.ammo,reload:weapon.reload,cooldown:weapon.cooldown.fire,
      melee:!!weapon.attack?.melee,x,y,z,yaw,warp,frame:t.frameId,state:t.state,stateTicks:t.stateTicks,heat:t.heat,
      redline:t.isRedline,guarding:t.isGuarding,cuttingHoming:this.cuttingHoming}
  }
}

export class CombatCore {
  constructor(config,{frame='medium_standard',weapon='standard_rifle',distance=0,enemyWeapon='standard_rifle'}={}){
    this.config=config
    this.time=this.serial=0
    this.shots=[]
    this.player=new Fighter(config,frame,weapon,distance/2)
    this.enemy=distance?new Fighter(config,'medium_standard',enemyWeapon,-distance/2):null
    this.units=this.enemy?[this.player,this.enemy]:[this.player]
    this.thermal=this.player.thermal
    this.mover=this.player.mover
    this.buffer=this.player.buffer
  }
  useConfig(config){this.pending=config}
  tick(command={},other={}){
    if(this.pending){this.config=this.pending;this.pending=null}
    const config=this.config
    this.time++
    this.player.move(command,this.enemy,config)
    if(!this.enemy)return
    this.enemy.move(other,this.player,config)
    for(const [i,u] of this.units.entries())u.weapon.advance(u,this.units[1-i],this,i)
    this.shots=this.shots.filter(b=>{
      const target=this.units[1-b.owner]
      const miss=fly(b,target.previous,target.mover,target.cuttingHoming)
      if(miss<=config.ext.physics.unit_radius_m+b.w.projectile_radius_m){
        target.hits.push(b.hit)
        return false
      }
      return b.left>0
    })
    for(const u of this.units){
      damage(u,u.hits,config)
      u.hits.length=0
    }
  }
  snapshot(){
    const unit=this.player.snapshot(),enemy=this.enemy?.snapshot()
    const range=enemy?length(diff(enemy,unit)):0
    return {tick:this.time,unit,enemy,range,sync:synced(this.config.weapons[this.player.weapon.id],range),
      shots:this.shots.map(b=>({...b.p,id:b.id,owner:b.owner,dir:{...b.dir},weapon:b.w.id}))}
  }
}
