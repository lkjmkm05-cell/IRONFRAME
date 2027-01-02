// 전투 기체 하나의 모습. 사진 로봇과 기본 로봇을 같은 방법으로 움직인다.
import * as T from '../../t.js'
import {baseUnit} from '../play/unit.js'
import {createBaseRobotRig} from '../base-robot-rig.js'
import {hasten} from '../artic/gaze.js'
import {arm,armBot} from './arsenal.js'
import {Hold} from './feel.js'
import {Stance,decorate,turn} from './stance.js'

export {arm}
export const baseRobot=()=>baseUnit(createBaseRobotRig())
export const botRobot=()=>armBot(baseRobot())
const reach=6 // 총구와 기체 중심의 최대 거리(m)
const centre=2.65
const looks={OverheatShutdown:[.62,.36,.32],LandingVent:[.95,.86,.72]}

export class Puppet {
  constructor(scene,actor,foe,tone=[1,1,1]){
    this.foe=foe
    this.hold=new Hold()
    this.tone=tone
    this.hero=new T.Group()
    // 기울일 때는 발이 아니라 몸 가운데를 중심으로 돈다.
    this.tilt=new T.Group()
    this.tilt.position.y=centre
    const color=foe?0xff8a5a:0x5ff0cf
    this.ring=new T.Mesh(new T.RingGeometry(1.75,2.02,40),new T.MeshBasicMaterial({color,transparent:true,opacity:.6,depthWrite:false}))
    this.ring.rotation.x=-Math.PI/2
    this.shield=new T.Mesh(new T.CylinderGeometry(2.3,2.3,4.4,20,1,true,-.8,1.6),
      new T.MeshBasicMaterial({color:0x7fb4ff,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}))
    this.shield.position.y=centre
    this.bubble=new T.Mesh(new T.SphereGeometry(3.3,24,16),new T.MeshBasicMaterial({color:0x73e7ff,transparent:true,opacity:.2,depthWrite:false}))
    this.bubble.position.y=centre
    const flame=new T.ConeGeometry(.17,1.7,8,1,true)
    flame.rotateX(Math.PI);flame.translate(0,-.85,0)
    const glow=new T.MeshBasicMaterial({color:0x9ff4ff,transparent:true,opacity:.5,depthWrite:false,blending:T.AdditiveBlending})
    this.jets=[-.42,.42].map(x=>{
      const jet=new T.Mesh(flame,glow)
      jet.position.set(x,.75,-.75)
      this.tilt.add(jet)
      return jet
    })
    this.hero.add(this.tilt,this.shield,this.bubble)
    scene.add(this.hero,this.ring)
    this.use(actor)
  }
  // 반환한 기체는 부른 쪽에서 정리한다.
  use(actor){
    const old=this.actor
    this.hold.reset()
    if(old){
      this.tilt.remove(old.body)
      // 다시 나올 수 있으므로 피격 색을 지우고 넘긴다.
      for(const {material,color} of this.paints)material.color.copy(color)
    }
    this.actor=actor
    this.stance=new Stance(actor.rig,actor.arms)
    actor.brace=(a,m)=>decorate(a.rig,m,this.stance)
    actor.body.position.y=-centre
    this.tilt.add(actor.body)
    const paints=new Set()
    actor.body.traverse(mesh=>{if(mesh.isMesh)for(const m of [].concat(mesh.material))if(m.color)paints.add(m)})
    this.paints=[...paints].map(material=>({material,color:material.color.clone()}))
    this.light=''
    this.facing=undefined
    return old
  }
  paint(u){
    const {tone}=this,light=u.flash?(this.foe?[1.9,1.9,1.9]:[2,.75,.6]):looks[u.state]??(u.stun?[1.2,1.08,.68]:u.redline?[1.2,.82,.68]:[1,1,1])
    const key=light.join()
    if(key===this.light)return
    this.light=key
    for(const {material,color} of this.paints)material.color.setRGB(color.r*light[0]*tone[0],color.g*light[1]*tone[1],color.b*light[2]*tone[2])
  }
  update(u,aim,range,dt){
    const shown=this.hero.visible=this.ring.visible=!!u?.hp
    const s=this.stance,{hold}=this
    if(!shown||s.warp!==u.warp)hold.reset()
    if(!shown)return
    const scale=u.boss?u.height/(centre*2):1
    this.hero.scale.setScalar(scale)
    this.ring.scale.setScalar(scale)
    // 멈춘 동안에도 위치는 계속 따라간다.
    const attack=hold.delay(u.attack),still=hold.step(dt)
    if(still)s.at={x:u.x,z:u.z}
    else s.update(attack===u.attack?u:{...u,attack},aim,range,dt)
    this.hero.position.set(u.x,u.y,u.z)
    // Wind up the shock wave and follow through after the damage tick.
    const wind=u.warning?.kind==='slam'?1-u.warning.left/u.warning.duration:0
    const strike=u.release?.kind==='slam'?Math.max(0,1-u.release.age/28)**2:0
    if(u.boss)this.hero.position.y-=(s.slump*.5+strike*.32)*scale
    this.hero.rotation.y=s.yaw
    this.ring.position.set(u.x,.08,u.z)
    // 쓰러지면 등을 대고 눕는다.
    this.tilt.rotation.set((s.leanX+(u.boss?s.slump*.62-wind*wind*.22+strike*.56:0))*(1-s.fall)-1.48*s.fall,0,s.leanZ*(1-s.fall))
    this.tilt.position.y=centre*(1-s.fall)+.85*s.fall+.22*s.glide+1.1*s.hover-.03*s.crouch
    if(this.actor.arms?.blade)this.actor.blade.cutting=s.cutting
    if(!still)this.actor.apply(s.mode,s.t,dt)
    this.paint(u)
    this.shield.visible=s.guard>.05
    // 사진 방패가 있으면 막은 옅게 둔다.
    this.shield.material.opacity=(u.guarding?.38:.16)*s.guard*(this.actor.arms?.shield?.35:1)
    this.bubble.visible=!!(u.shield||u.rise)
    const thrust=u.state==='AerialAscent'?1:Math.max(s.glide,.85*s.hover)
    for(const jet of this.jets){
      jet.visible=thrust>.08
      jet.scale.setScalar(Math.max(.01,thrust*(.9+.1*Math.sin(s.time*70))))
      // 대시할 때는 뒤로, 상승할 때는 아래로, 떠서 이동할 때는 그 사이로 뿜는다.
      jet.rotation.x=u.state==='AerialAscent'?.15:.65+.5*s.glide
    }
  }
  // 탄이 나오는 자리. 기체 중심에서 잰 거리로 돌려준다.
  muzzle(){
    const {actor,hero}=this,{gun,blade}=actor.arms??{}
    let at
    if(gun)at=gun.muzzle()
    else{
      const side=blade?'L':'R',id=['hand','fore','arm'].map(k=>k+side).find(k=>actor.mounts.has(k))
      if(!id)return new T.Vector3()
      const mount=actor.mounts.get(id)
      mount.updateWorldMatrix(true,false)
      at=new T.Vector3(...actor.rig.pins[id]).applyMatrix4(mount.matrixWorld)
    }
    return at.sub(hero.position).sub(new T.Vector3(0,centre*hero.scale.y,0)).clampLength(0,reach*hero.scale.y)
  }
  // 방향별 사진과 뒷머리는 카메라가 보는 쪽에 맞춰 고른다.
  look(camera,dt){
    if(!this.hero.visible)return
    const {actor,hero}=this
    const now=Math.atan2(camera.position.x-hero.position.x,camera.position.z-hero.position.z)-hero.rotation.y
    if(actor.haste&&dt>0&&this.facing!==undefined)actor.haste.value=hasten(actor.haste.value,Math.abs(turn(now-this.facing))/dt,dt)
    this.facing=now
    actor.look?.(camera)
  }
}
