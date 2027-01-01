// V64's motion, hit callbacks, arena scale, durability and scoring. game.js
// owns the legacy garage DOM, so this three-drone melee loop has no DOM I/O.
import { Motion } from '../../motion.js'
import { attackPhase } from './pose.js'
import {weapons,sheathTime,releaseTime,timing} from '../equipment/melee.js'
export const attacks={punch:{reach:4.4,damage:2},kick:{reach:5.4,damage:3},shot:{reach:12,damage:1}}
// 총은 몸을 이만큼까지만 틀어 쏘고, 방패는 정면에서 이 각도 안의 탄만 막는다.
const swivel=.9,muzzleSpeed=24,cadence=.38
export const cover=1.35
const turn=a=>Math.atan2(Math.sin(a),Math.cos(a))
const approach=(v,goal,step)=>v<goal?Math.min(goal,v+step):Math.max(goal,v-step)
export const goal=10,bodyHeight=5.8*.91
const TAU=Math.PI*2
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function constrain(p,limit){
  const r=Math.hypot(p.x,p.z)
  if(r>limit){p.x*=limit/r;p.z*=limit/r}
}
export class Match {
  constructor(rig,random=Math.random,{gun=false,shield=false,melee,sheath=false}={}){
    this.weapon=weapons[melee]
    this.saberSide=-1
    this.sheath=!!(this.weapon?.draw&&sheath)
    this.stowed=this.sheath;this.returning=0;this.lastAttack=0
    this.gun=gun;this.shield=shield
    this.aim=0;this.aimYaw=0;this.hold=0;this.cool=0;this.guard=0;this.bullets=[]
    this.player={x:0,z:0}
    this.motor=new Motion(Math.PI)
    this.stride=bodyHeight*rig.stride
    this.rng=random
    this.hp=100;this.kills=0;this.time=0;this.hit=0;this.walk=0;this.moving=false
    this.foes=[];this.shots=[];this.events=[];this.serial=0;this.queued=null
    this.result=null
    this.spawn(-.21,6.5);this.spawn(2.08,9.8);this.spawn(4.32,10.5)
  }
  spawn(azimuth,radius=13){
    const p=this.player
    let x,z
    for(let i=0;i<16;i++){
      const a=azimuth??(this.rng()*TAU+i*2.4)
      x=p.x+Math.sin(a)*radius;z=p.z-Math.cos(a)*radius
      if(Math.hypot(x,z)<21&&this.foes.every(f=>distance(f,{x,z})>3))break
    }
    const f={x,z,id:this.serial++,hp:3,t:1.75+this.rng()*.6+this.foes.length*.44,flash:0}
    constrain(f,21.8);this.foes.push(f)
  }
  closest(){
    let target=null,d=Infinity
    for(const f of this.foes){
      const range=distance(f,this.player)
      if(range<d){target=f;d=range}
    }
    return {target,d}
  }
  request(kind){
    if(!this.result&&(kind==='punch'||kind==='kick'))this.queued={kind,until:this.time+.255}
  }
  // 탄이 닿을 때 드론이 가 있을 방향. 사거리 밖이면 보는 쪽으로 쏜다.
  bearing(target,d){
    if(!target||d>attacks.shot.reach+1)return this.motor.yaw
    const p=this.player,t=d/muzzleSpeed
    return Math.atan2(target.x+(target.vx||0)*t-p.x,target.z+(target.vz||0)*t-p.z)
  }
  stats(kind){
    return kind==='punch'&&this.weapon?this.weapon:attacks[kind]
  }
  wound(f,kind,dx,dz){
    f.hp-=(weapons[kind]??attacks[kind]).damage;f.flash=.13
    this.events.push({type:f.hp<=0?'kill':'strike',kind,x:f.x,z:f.z})
    if(f.hp<=0){
      this.foes.splice(this.foes.indexOf(f),1);this.kills++
      if(this.foes.length+this.kills<goal)this.spawn()
    }else{
      f.x+=dx;f.z+=dz
      constrain(f,22)
    }
  }
  fire(){
    const p=this.player,a=this.motor.yaw+this.aimYaw,x=Math.sin(a),z=Math.cos(a)
    const b={x:p.x+x*1.6,z:p.z+z*1.6,vx:x*muzzleSpeed,vz:z*muzzleSpeed,left:attacks.shot.reach+1}
    this.bullets.push(b);this.cool=cadence
    this.events.push({type:'shoot',bullet:b})
  }
  impact(kind){
    const weapon=kind==='melee'?this.weapon:null
    const p=this.player,{reach}=weapon??attacks[kind],a=this.motor.yaw
    if(weapon)kind=weapon.id
    let hits=0
    for(const f of [...this.foes]){
      const d=distance(p,f),dx=f.x-p.x,dz=f.z-p.z
      if(d>reach||dx*Math.sin(a)+dz*Math.cos(a)<d*(weapon?Math.cos(weapon.halfAngle):.38))continue
      hits++
      const push=weapon?weapon.push/(d||1):.22
      this.wound(f,kind,dx*push,dz*push)
    }
    if(!hits)this.events.push({type:'miss',kind})
  }
  advance(dt,input={}){
    if(this.result||dt<=0)return
    this.time+=dt;this.hit=Math.max(0,this.hit-dt)
    const p=this.player,m=this.motor,{target,d}=this.closest()
    const x=input.x||0,z=input.z||0,n=Math.hypot(x,z),go=n>.09
    const aim=target?Math.atan2(target.x-p.x,target.z-p.z):m.yaw
    if(this.queued&&this.queued.until<this.time)this.queued=null
    // A fresh press swings immediately. A hold with the stick tilted lets
    // the pilot keep walking between opponents instead of attacking empty air.
    const swap=k=>this.gun&&k==='punch'?'shot':k
    const held=swap(input.attack),repeat=this.stats(held)
    const kind=swap(this.queued?.kind)||(repeat&&(!go||d<=repeat.reach)?held:null)
    if(this.sheath){
      if(m.action||kind||held)this.lastAttack=this.time
      if(go||kind||held||d<=this.weapon.reach+.8){
        // 손이 이미 떨어졌다면 다시 공격할 때 허리에서 뽑는다.
        if(this.returning>=releaseTime)this.stowed=true
        this.returning=0
      }
      else if(!this.stowed&&this.time-this.lastAttack>=3){
        this.returning+=dt
        if(this.returning>=sheathTime){this.stowed=true;this.returning=0}
      }
    }
    const shooting=kind==='shot'&&!m.action,guarding=this.shield&&!!input.block&&!m.action&&!kind
    // Idle feet should not pivot as a drone circles the pilot.
    let heading=go?Math.atan2(x,z):m.yaw
    // Assist only inside melee range. Never auto-walk or fire for the player.
    if(!m.action&&(kind==='punch'||kind==='kick')){
      if(d<=this.stats(kind).reach+.8)heading=aim
      const delta=Math.atan2(Math.sin(heading-m.yaw),Math.cos(heading-m.yaw))
      if(Math.abs(delta)<.26||d>this.stats(kind).reach+.8){
        if(kind==='punch'&&this.weapon){
          this.drawing=this.stowed;this.stowed=false
          this.swing=timing(this.weapon,this.drawing)
          m.act('melee')
        }else m.act(kind)
        this.queued=null
        // Plant the support foot before attacking, including after a sprint.
        m.vx=m.vz=0
      }else if(this.queued)this.queued.until=this.time+.12
    }
    let pace=go?Math.min(n,1)*4.3:0
    this.cool=Math.max(0,this.cool-dt)
    this.hold=m.action?0:shooting?.55:Math.max(0,this.hold-dt)
    if(this.hold){
      const way=this.bearing(target,d),off=turn(way-m.yaw)
      // 걷는 방향에서 크게 벗어난 적은 멈춰 돌아선 뒤 쏜다.
      if(shooting&&(!go||Math.abs(off)>swivel)){heading=way;pace=0}
      this.aimYaw=approach(this.aimYaw,Math.max(-swivel,Math.min(swivel,off)),9*dt)
      this.aim=approach(this.aim,1,dt/.13)
      if(shooting){
        if(this.queued)this.queued.until=this.time+.12
        if(this.aim===1&&!this.cool&&Math.abs(turn(off-this.aimYaw))<.08){this.fire();this.queued=null}
      }
    }else this.aim=approach(this.aim,0,dt/.2)
    this.guard=approach(this.guard,guarding?1:0,dt/.12)
    if(guarding){pace*=.45;if(!go)heading=aim}
    if(m.action)heading=m.yaw
    const ox=p.x,oz=p.z
    const swinging=m.action==='melee'
    const contact=m.update(p,dt,{heading,speed:pace,melee:this.swing})
    if(swinging&&!m.action&&this.weapon.alternate)this.saberSide*=-1
    const travel=Math.hypot(p.x-ox,p.z-oz)
    this.moving=travel/dt>.18
    this.walk=(this.walk+travel/this.stride)%1
    if(contact)this.impact(contact)
    this.bullets=this.bullets.filter(b=>{
      b.x+=b.vx*dt;b.z+=b.vz*dt;b.left-=muzzleSpeed*dt
      const f=this.foes.find(f=>distance(f,b)<1.3)
      if(f)this.wound(f,'shot',b.vx*.012,b.vz*.012)
      return !f&&b.left>0
    })
    if(this.kills>=goal){this.result='won';return}
    for(const f of this.foes){
      const d=Math.max(.001,distance(f,p)),u=(p.x-f.x)/d,v=(p.z-f.z)/d
      // A melee-only pilot needs enemies to enter the 4.4 unit punch radius.
      const speed=d>3.45?2+this.kills*.13:d<2.75?-2.5:0
      const strafe=(f.id%2?-1:1)*(d>5?1.06:.78)
      f.vx=u*speed+v*strafe;f.vz=v*speed-u*strafe
      f.x+=f.vx*dt;f.z+=f.vz*dt
      // Leave space for the feet and the drone shell even when a player
      // steers directly through the target.
      if(d<2.48){f.x=p.x-u*2.48;f.z=p.z-v*2.48}
      f.flash=Math.max(0,f.flash-dt);f.t-=dt
      if(f.t<=0){
        const length=Math.max(1,distance(f,p))
        this.shots.push({x:f.x,z:f.z,vx:9*(p.x-f.x)/length,vz:9*(p.z-f.z)/length,ttl:5})
        f.t=1.65+this.rng()*.65
      }
    }
    // Keep the drones from stacking when they converge on a stationary pilot.
    for(let i=0;i<this.foes.length;i++)for(let j=0;j<i;j++){
      const a=this.foes[i],b=this.foes[j],d=distance(a,b)
      if(d>=2.65||!d)continue
      const k=(2.65-d)*.5/d,dx=(a.x-b.x)*k,dz=(a.z-b.z)*k
      a.x+=dx;a.z+=dz;b.x-=dx;b.z-=dz
    }
    for(const f of this.foes)constrain(f,22.8)
    this.shots=this.shots.filter(s=>{
      s.x+=s.vx*dt;s.z+=s.vz*dt;s.ttl-=dt
      if(distance(s,p)<1.32){
        const a=m.yaw,front=-(s.vx*Math.sin(a)+s.vz*Math.cos(a))/Math.hypot(s.vx,s.vz)
        if(this.guard>.6&&front>Math.cos(cover))
          this.events.push({type:'block',x:p.x+Math.sin(a)*1.5,z:p.z+Math.cos(a)*1.5})
        else if(!this.hit){
          this.hp=Math.max(0,this.hp-10);this.hit=.28
          this.events.push({type:'damage',x:p.x,z:p.z})
        }
        return false
      }
      return s.ttl>0
    })
    if(!this.hp)this.result='lost'
  }
  step(seconds,input){
    this.events.length=0
    let dt=Math.min(.12,seconds)
    while(dt>0){
      const slice=Math.min(1/90,dt)
      this.advance(slice,input);dt-=slice
    }
    return this.events
  }
  // 걷기와 대기 동작 위에 얹을 팔 자세.
  arms(){
    const melee=this.motor.action==='melee'?{move:this.drawing?'draw':'attack',age:this.motor.age}:
      this.returning?{move:'sheathe',age:this.returning}:{move:this.stowed?'stowed':'ready'}
    if(this.weapon?.alternate)melee.side=this.saberSide
    return {melee,aim:this.aim,yaw:this.aimYaw,recoil:Math.max(0,1-(cadence-this.cool)/.16)*(this.cool>0?1:0),block:this.guard}
  }
  pose(){
    const m=this.motor
    if(m.action==='melee')return {mode:'punch',t:m.age/this.swing.duration}
    if(m.action)return {mode:m.action,t:attackPhase(m.action,m.age)}
    return this.moving?{mode:'walk',t:this.walk}:{mode:'idle',t:this.time/3.2}
  }
}
