// 전투 상태를 로봇의 자세로 바꾼다. 판정에는 관여하지 않고, 화면 없이 시험할 수 있다.
import {Matrix4,Quaternion,Vector3} from '../../t.js'
import {solveLeg} from '../rig-trial/motion.js'
import {steer,along} from '../equipment/mount.js'
import {bodyHeight} from '../play/match.js'

const TAU=Math.PI*2,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
export const turn=a=>Math.atan2(Math.sin(a),Math.cos(a))
const ease=(now,goal,rate,dt)=>goal+(now-goal)*Math.exp(-rate*dt)
// 오버히트로 추진기가 꺼졌을 때만 걷는다. 발이 너무 빨리 돌지 않게 걸음 수를 제한한다.
const cadence=2
const levels=['guard','aim','glide','hover','rise','crouch','slump','fall']

// 주먹을 뒤로 당긴 채 돌진하다가 닿을 때쯤 뻗는다. 타격 뒤에는 회수 동작을 끝까지 보여 준다.
export function strikeTime({age,travel,windup},range){
  if(age<windup)return .24*age/windup
  if(age>=travel)return Math.min(.99,.4375+.55*(age-travel)/18)
  const near=clamp(1-(range-2)/6),late=((age-windup)/Math.max(1,travel-windup))**4
  return .24+.1975*Math.max(near,late)
}

// 2타와 3타는 짧은 준비 뒤 판정 틱에 끝까지 뻗고, 회수하는 동안 거둔다.
export const followTime=({age,travel,windup,recovery})=>age<travel?Math.min(1,age/(windup+1)):1+Math.min(1,(age-travel)/recovery)
// 발차기 동작의 53%가 타격 시점이다.
const kickTime=u=>u<=1?.1+.43125*u**1.5:.53125+.45*(u-1)

export class Stance {
  constructor(rig){
    this.stride=Math.max(.5,bodyHeight*(rig.stride||.4))
    this.reset()
  }
  reset(){
    this.warp=this.at=undefined
    this.vx=this.vz=this.walk=this.time=this.leanX=this.leanZ=this.recoil=this.jab=0
    this.mode='idle';this.t=0
    for(const k of levels)this[k]=0
  }
  // aim은 상대가 있는 방향, range는 상대까지의 거리다.
  update(u,aim,range,dt){
    // 다시 대전하면 warp가 처음 값으로 돌아오므로 한 번에 옮겨진 거리도 본다.
    if(this.warp!==u.warp||this.at&&Math.hypot(u.x-this.at.x,u.z-this.at.z)>4){
      this.reset()
      this.warp=u.warp
      this.yaw=aim
    }
    const last=this.at
    this.at={x:u.x,z:u.z}
    if(dt<=0)return this
    this.time+=dt
    const dx=last?u.x-last.x:0,dz=last?u.z-last.z:0
    this.vx=ease(this.vx,dx/dt,16,dt);this.vz=ease(this.vz,dz/dt,16,dt)
    const speed=Math.hypot(this.vx,this.vz),ground=u.y<=0
    const is=name=>u.state===name,shooting=!!u.attack&&!u.attack.melee
    const dash=is('BoostDash')||is('ChaffStep')
    const moving=speed>1.2&&!u.stun&&!u.down&&(ground||dash)&&!is('ShieldGuard')&&!is('LandingVent')
    // 평소에는 바닥에서 떠서 이동한다. 판정 위치는 바닥 그대로다.
    const hovering=moving&&ground&&!is('OverheatShutdown')&&!u.melee
    // 이동하는 쪽을 보고 나아가다가, 공격하거나 막을 때는 상대를 본다.
    const face=u.down?this.yaw:u.attack||u.guarding||is('ShieldGuard')||is('ChaffStep')||!moving?aim:u.yaw
    this.yaw=turn(this.yaw+turn(face-this.yaw)*(1-Math.exp(-15*dt)))

    const goal={guard:is('ShieldGuard')?1:0,aim:shooting?1:0,glide:dash||u.melee&&!(u.attack?.stage>1)&&u.attack?.age<u.attack?.travel?1:0,hover:hovering?1:0,
      rise:!ground&&!dash&&!u.melee&&!u.down?1:0,crouch:is('LandingVent')?1:u.stun?.55:is('ShieldGuard')?.4:0,
      fall:u.down?1:0,slump:is('OverheatShutdown')?1:u.stun?.7:0}
    const quick={guard:26,aim:32,glide:18,hover:9,rise:10,crouch:22,slump:12,fall:u.down?13:8}
    for(const k of levels)this[k]=ease(this[k],goal[k],quick[k],dt)
    this.recoil=shooting&&u.attack.age>=u.attack.windup?clamp(1-(u.attack.age-u.attack.windup)/9):ease(this.recoil,0,12,dt)

    // 몸은 나아가는 쪽으로 기운다. 앞으로는 크게, 옆과 뒤로는 작게.
    const c=Math.cos(this.yaw),s=Math.sin(this.yaw)
    const ahead=(this.vx*s+this.vz*c)/28,side=(this.vx*c-this.vz*s)/28
    const amount=dash||u.melee||hovering?1:.35
    this.leanX=ease(this.leanX,clamp(ahead,-.45,1)*.42*amount,11,dt)
    this.leanZ=ease(this.leanZ,-clamp(side,-1,1)*.3*amount,11,dt)

    // 왼팔은 대기 자세 위에 얹는다. 음수는 당긴 상태, 1은 끝까지 뻗은 상태다.
    const follow=u.attack?.melee&&u.attack.stage>1?followTime(u.attack):0
    this.jab=u.attack?.stage===2&&follow?follow<=1?-.6+1.6*follow**2:2-follow:ease(this.jab,0,20,dt)
    if(follow){
      this.mode=u.attack.stage===2?'idle':'kick'
      this.t=u.attack.stage===2?this.idle||0:kickTime(follow)
    }else if(u.attack?.melee){
      const t=strikeTime(u.attack,range)
      this.t=this.mode==='punch'&&u.attack.age>1?Math.max(this.t,t):t
      this.mode='punch'
    }else if(moving&&!dash&&!hovering){
      const along=this.vx*s+this.vz*c<-.25*speed?-1:1
      this.walk+=along*Math.min(cadence*dt,Math.hypot(dx,dz)/this.stride)
      this.walk-=Math.floor(this.walk)
      this.mode='walk';this.t=this.walk
    }else{
      this.mode='idle'
      // 공중과 대시에서는 숨 쉬는 동작을 멈춘다.
      if(ground&&!dash&&!hovering)this.idle=((this.idle||0)+dt/3.2)%1
      this.t=this.idle||0
    }
    return this
  }
}

const upper=/^(chest|pack|head|(arm|fore|hand|guard|wing)[RL])$/
const shift=(x,y,z)=>new Matrix4().makeTranslation(x,y,z)
function about(p,rotation){
  return shift(p.x,p.y,p.z).multiply(rotation).multiply(shift(-p.x,-p.y,-p.z))
}
// 한 행렬을 여러 파츠가 함께 쓰므로 한 번씩만 움직인다.
function shiftAll(m,pick,by){
  const moved=new Map()
  for(const id of Object.keys(m))if(pick(id)){
    if(!moved.has(m[id]))moved.set(m[id],by.clone().multiply(m[id]))
    m[id]=moved.get(m[id])
  }
}
// 다리 길이는 그대로 두고 발목을 옮긴다.
function plant(rig,m,s,offset,pitch,pole){
  const [a,b,c]=['thigh','shin','foot'].map(k=>new Vector3(...rig.pins[k+s]))
  const hip=a.clone().applyMatrix4(m.root),knee=b.clone().applyMatrix4(m['thigh'+s]),ankle=c.clone().applyMatrix4(m['foot'+s])
  const line=ankle.clone().sub(hip).normalize(),bend=knee.sub(hip)
  bend.addScaledVector(line,-bend.dot(line))
  if(bend.length()<1e-4*rig.height)bend.set(0,0,1)
  bend.normalize().lerp(new Vector3(s==='R'?-.12:.12,0,1),pole)
  const leg=solveLeg(a,b,c,hip,ankle.clone().add(offset),bend.normalize())
  m['thigh'+s]=leg.upper
  m['shin'+s]=leg.lower
  const foot=shift(...leg.end.clone().sub(ankle)).multiply(m['foot'+s])
  m['foot'+s]=about(leg.end,new Matrix4().makeRotationX(pitch)).multiply(foot)
}

// 대기·걷기·주먹 동작 위에 얹는다. 모든 파츠는 관절을 중심으로만 돌아 모양이 늘어나지 않는다.
export function decorate(rig,m,s){
  const H=rig.height,{crouch,rise,slump,guard,aim,recoil}=s,glide=Math.max(s.glide,.75*s.hover)
  // 발차기는 자체 다리 자세를 쓴다.
  const legs=s.mode==='kick'?0:Math.max(crouch,glide,rise)
  if(legs>.003){
    const drop=.075*H*crouch
    if(drop)shiftAll(m,id=>!/^(thigh|shin|foot)/.test(id),shift(0,-drop,0))
    for(const side of ['R','L']){
      const R=side==='R',air=new Vector3(0,(.05*glide*(R?1.5:1)+.035*rise*(R?1.6:1))*H,(-.15*glide*(R?1.2:.75)-.05*rise*(R?1.3:.5))*H)
      plant(rig,m,side,air,.5*glide+.38*rise,clamp(legs*1.4))
      if(rig.pins['skirt'+side]&&m['skirt'+side])
        m['skirt'+side]=about(new Vector3(...rig.pins['skirt'+side]).applyMatrix4(m.root),new Matrix4().makeRotationX(-.22*crouch+.1*glide)).multiply(m['skirt'+side])
    }
  }
  if(slump>.003)shiftAll(m,id=>upper.test(id),about(new Vector3(...rig.pins.chest).applyMatrix4(m.root),new Matrix4().makeRotationX(.2*slump)))
  if(slump>.003)m.head=about(new Vector3(...rig.pins.head).applyMatrix4(m.chest),new Matrix4().makeRotationX(.22*slump)).multiply(m.head)
  if(aim>.003){
    const way=(x,y)=>new Vector3(x,y,1)
    const fore=along(rig,'foreR','handR',way(.05,.04+.3*recoil))
    steer(rig,m,'R',{arm:along(rig,'armR','foreR',way(-.14,-.75+.2*recoil)),fore,hand:fore},aim)
  }
  if(Math.abs(s.jab)>.003){
    const reach=clamp(s.jab),back=clamp(-s.jab),amount=clamp(3*Math.abs(s.jab))
    shiftAll(m,id=>upper.test(id),about(new Vector3(...rig.pins.chest).applyMatrix4(m.root),new Matrix4().makeRotationY(.2*back-.34*reach)))
    const fore=along(rig,'foreL','handL',new Vector3(-.16*reach,.35*back+.03*reach,1))
    steer(rig,m,'L',{arm:along(rig,'armL','foreL',new Vector3(.3*back-.12*reach,-.75*back-.08*reach,1-1.7*back)),fore,hand:fore},amount)
  }
  if(guard>.003)for(const side of ['L','R']){
    const k=side==='L'?1:-1,fore=along(rig,'fore'+side,'hand'+side,new Vector3(-.5*k,1,.34))
    steer(rig,m,side,{arm:along(rig,'arm'+side,'fore'+side,new Vector3(.02*k,-.6,1)),fore,hand:fore},guard)
  }
  return m
}
