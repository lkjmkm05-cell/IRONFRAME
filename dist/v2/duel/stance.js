// 전투 상태를 로봇의 자세로 바꾼다. 판정에는 관여하지 않고, 화면 없이 시험할 수 있다.
import {Euler,Matrix4,Quaternion,Vector3} from '../../t.js'
import {solveLeg} from '../rig-trial/motion.js'
import {steer,along} from '../equipment/mount.js'
import {bodyHeight} from '../play/match.js'

const TAU=Math.PI*2,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
export const turn=a=>Math.atan2(Math.sin(a),Math.cos(a))
const mix=(a,b,t)=>a+(b-a)*t
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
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

// 주먹 시각을 0(시작), 1(타격), 2(회수 끝)로 바꾼다.
const progress=t=>t<=.4375?t/.4375:1+(t-.4375)/.5525
// 2타와 3타는 짧은 준비 뒤 판정 틱에 끝까지 뻗고, 회수하는 동안 거둔다.
export const followTime=({age,travel,windup,recovery})=>age<travel?Math.min(1,age/(windup+1)):1+Math.min(1,(age-travel)/recovery)
// 발차기 동작의 53%가 타격 시점이다.
const kickTime=u=>u<=1?.1+.43125*u**1.5:.53125+.45*(u-1)
// 왼주먹. 음수는 당긴 상태, 1은 끝까지 뻗은 상태다.
const jabReach=u=>u<=.55?-.6*smooth(u/.55):u<=1?mix(-.6,1,((u-.55)/.45)**1.5):2-u

// 칼의 방향과 날이 나아가는 방향으로 회전을 만든다.
function facing(direction,edge){
  const d=direction.normalize(),e=edge.addScaledVector(d,-edge.dot(d)).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(d,e,d.clone().cross(e)))
}
// 손의 자리는 오른 어깨에서 잰 팔 길이의 비율이다. 타격 틱에 칼끝이 앞을 향한다.
const radians=Math.PI/180
export function cut(stage,u){
  const s=smooth((u-.55)/.8),arc=Math.sin(Math.PI*s)
  if(stage===3){
    const pitch=mix(125,-62,s)*radians
    return {at:new Vector3(mix(-.1,.14,s),mix(.62,-.5,s),mix(.16,.7,s)+.12*arc),twist:-.12+.3*s,
      q:facing(new Vector3(0,Math.sin(pitch),Math.cos(pitch)),new Vector3(0,-Math.cos(pitch),Math.sin(pitch)))}
  }
  const way=stage===1?1:-1,yaw=way*mix(-110,75,s)*radians
  return {at:new Vector3(way*mix(-.48,.5,s)+.04,stage===1?-.3:-.16,mix(.36,.56,s)+.24*arc),twist:way*mix(-.34,.38,s),
    q:facing(new Vector3(Math.sin(yaw),.06,Math.cos(yaw)),new Vector3(way*Math.cos(yaw),0,-way*Math.sin(yaw)))}
}
const parry={at:new Vector3(.06,-.36,.62),q:facing(new Vector3(.6,.76,.22),new Vector3(0,0,1))}

export class Stance {
  // arms는 오른손에 든 것이다. 칼은 베고, 총을 들면 왼주먹과 발로 친다.
  constructor(rig,arms={}){
    this.arms=arms
    this.stride=Math.max(.5,bodyHeight*(rig.stride||.4))
    this.reset()
  }
  reset(){
    this.warp=this.at=undefined
    this.vx=this.vz=this.walk=this.time=this.leanX=this.leanZ=this.recoil=this.jab=0
    this.mode='idle';this.t=0
    this.stage=0;this.from=null;this.swing=null;this.cutting=null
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
    const hovering=!u.boss&&moving&&ground&&!is('OverheatShutdown')&&!u.melee
    // 이동하는 쪽을 보고 나아가다가, 공격하거나 막을 때는 상대를 본다.
    const face=u.down?this.yaw:u.attack||u.guarding||is('ShieldGuard')||is('ChaffStep')||!moving?aim:u.yaw
    this.yaw=turn(this.yaw+turn(face-this.yaw)*(1-Math.exp(-15*dt)))

    const goal={guard:is('ShieldGuard')?1:0,aim:shooting?1:0,glide:dash||u.melee&&!(u.attack?.stage>1)&&u.attack?.age<u.attack?.travel?1:0,hover:hovering?1:0,
      rise:!ground&&!dash&&!u.melee&&!u.down?1:0,crouch:is('LandingVent')?1:u.stun?.55:is('ShieldGuard')?.4:0,
      fall:u.down?1:0,slump:is('Collapse')||is('OverheatShutdown')?1:u.stun?.7:0}
    const quick={guard:26,aim:32,glide:18,hover:9,rise:10,crouch:22,slump:12,fall:u.down?13:8}
    for(const k of levels)this[k]=ease(this[k],goal[k],quick[k],dt)
    this.recoil=shooting&&u.attack.age>=u.attack.windup?clamp(1-(u.attack.age-u.attack.windup)/9):ease(this.recoil,0,12,dt)

    // 몸은 나아가는 쪽으로 기운다. 앞으로는 크게, 옆과 뒤로는 작게.
    const c=Math.cos(this.yaw),s=Math.sin(this.yaw)
    const ahead=(this.vx*s+this.vz*c)/28,side=(this.vx*c-this.vz*s)/28
    const amount=dash||u.melee||hovering?1:.35
    this.leanX=ease(this.leanX,clamp(ahead,-.45,1)*.42*amount,11,dt)
    this.leanZ=ease(this.leanZ,-clamp(side,-1,1)*.3*amount,11,dt)

    const a=u.attack?.melee?u.attack:null,stage=a?a.stage??1:0
    const phase=!a?0:stage>1?followTime(a):progress(strikeTime(a,range))
    const {blade,gun}=this.arms
    // 이어 치면 앞 동작이 멈춘 자리에서 다음 동작을 시작한다.
    if(stage&&(stage!==this.stage||a.age<this.age))this.from={jab:this.jab,swing:this.swing}
    this.stage=stage;this.age=a?.age
    const jabbing=!blade&&(stage===2||stage===1&&gun)
    this.jab=jabbing?mix(this.from.jab,jabReach(phase),smooth(phase/.4)):ease(this.jab,0,20,dt)
    this.cutting=null
    if(blade&&stage){
      const next=cut(stage,phase),{swing}=this.from,k=smooth(phase/.4)
      const weight=mix(swing?.weight??0,1,k)*(1-smooth((phase-1.4)/.6))
      this.swing={...next,weight}
      if(swing?.weight>.01)Object.assign(this.swing,{at:swing.at.clone().lerp(next.at,k),q:swing.q.clone().slerp(next.q,k),twist:mix(swing.twist,next.twist,k)})
      if(phase>.62&&phase<1.4)this.cutting=this.time
    }else if(this.swing)this.swing={...this.swing,weight:ease(this.swing.weight,0,20,dt)}
    if(stage&&(blade||jabbing)){
      this.mode='idle';this.t=this.idle||0
    }else if(stage===3){
      this.mode='kick';this.t=kickTime(phase)
    }else if(a){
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

// 오른팔과 칼을 함께 옮긴다. 손목은 관절에서만 돈다.
function wield(rig,m,{rest},{at,q},weight){
  const [a,b,c]=['armR','foreR','handR'].map(id=>new Vector3(...rig.pins[id]))
  const shoulder=a.clone().applyMatrix4(m.armR),reach=a.distanceTo(b)+b.distanceTo(c)
  const arm=solveLeg(a,b,c,shoulder,shoulder.clone().addScaledVector(at,reach),new Vector3(-1,-.7,-.25))
  const turned=x=>new Quaternion().setFromRotationMatrix(x)
  steer(rig,m,'R',{arm:turned(arm.upper),fore:turned(arm.lower),hand:q.clone().multiply(rest)},weight)
  if(!m.guardR)return
  const now=turned(m.guardR),spin=now.clone().slerp(turned(m.armR),.34*weight).multiply(now.invert())
  m.guardR=about(shoulder,new Matrix4().makeRotationFromQuaternion(spin)).multiply(m.guardR)
}
const level=new Quaternion()
// 대기·걷기·주먹 동작 위에 얹는다. 모든 파츠는 관절을 중심으로만 돌아 모양이 늘어나지 않는다.
export function decorate(rig,m,s,arms=s.arms??{}){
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
    // 칼을 들면 빈 왼팔로 쏜다.
    const side=arms.blade?'L':'R',k=arms.blade?-1:1,way=(x,y)=>new Vector3(k*x,y,1)
    const fore=along(rig,'fore'+side,'hand'+side,way(.05,.04+.3*recoil))
    steer(rig,m,side,{arm:along(rig,'arm'+side,'fore'+side,way(-.14,-.75+.2*recoil)),fore,hand:fore},aim)
  }
  if(Math.abs(s.jab)>.003){
    const reach=clamp(s.jab),back=clamp(-s.jab),amount=clamp(3*Math.abs(s.jab))
    shiftAll(m,id=>upper.test(id),about(new Vector3(...rig.pins.chest).applyMatrix4(m.root),new Matrix4().makeRotationY(.2*back-.34*reach)))
    const fore=along(rig,'foreL','handL',new Vector3(-.16*reach,.35*back+.03*reach,1))
    steer(rig,m,'L',{arm:along(rig,'armL','foreL',new Vector3(.3*back-.12*reach,-.75*back-.08*reach,1-1.7*back)),fore,hand:fore},amount)
  }
  // 사진 방패는 세워서 앞을 막는다.
  if(guard>.003&&arms.shield){
    const fore=new Quaternion().setFromEuler(new Euler(-.12,-1.42,0,'YXZ'))
    steer(rig,m,'L',{arm:along(rig,'armL','foreL',new Vector3(-.3,-.42,1)),fore,hand:fore},guard)
  }
  if(guard>.003)for(const side of ['L','R']){
    if(side==='L'?arms.shield:arms.blade||arms.gun)continue
    const k=side==='L'?1:-1,fore=along(rig,'fore'+side,'hand'+side,new Vector3(-.5*k,1,.34))
    steer(rig,m,side,{arm:along(rig,'arm'+side,'fore'+side,new Vector3(.02*k,-.6,1)),fore,hand:fore},guard)
  }
  if(arms.blade){
    const {swing}=s
    if(swing?.weight>.003){
      shiftAll(m,id=>upper.test(id),about(new Vector3(...rig.pins.chest).applyMatrix4(m.root),new Matrix4().makeRotationY(swing.twist*swing.weight)))
      wield(rig,m,arms.blade,swing,swing.weight)
    }
    if(guard>.003)wield(rig,m,arms.blade,parry,guard)
  }
  arms.gun?.point(m,aim,level)
  return m
}
