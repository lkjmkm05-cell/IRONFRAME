// V64's motion, hit callbacks, arena scale, durability and scoring. game.js
// owns the legacy garage DOM, so this three-drone melee loop has no DOM I/O.
import { Motion } from '../../motion.js'
import { attackPhase } from './pose.js'
export const attacks={punch:{reach:4.4,damage:2},kick:{reach:5.4,damage:3}}
export const goal=10,bodyHeight=5.8*.91
const TAU=Math.PI*2
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function constrain(p,limit){
  const r=Math.hypot(p.x,p.z)
  if(r>limit){p.x*=limit/r;p.z*=limit/r}
}
export class Match {
  constructor(rig,random=Math.random){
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
  impact(kind){
    const p=this.player,{reach,damage}=attacks[kind],a=this.motor.yaw
    let hits=0
    for(const f of [...this.foes]){
      const d=distance(p,f),dx=f.x-p.x,dz=f.z-p.z
      if(d>reach||dx*Math.sin(a)+dz*Math.cos(a)<d*.38)continue
      hits++
      f.hp-=damage;f.flash=.13
      this.events.push({type:f.hp<=0?'kill':'strike',kind,x:f.x,z:f.z})
      if(f.hp<=0){
        this.foes.splice(this.foes.indexOf(f),1);this.kills++
        if(this.foes.length+this.kills<goal)this.spawn()
      }else{
        f.x+=dx*.22;f.z+=dz*.22
        constrain(f,22)
      }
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
    const repeat=attacks[input.attack]
    const kind=this.queued?.kind||(repeat&&(!go||d<=repeat.reach)?input.attack:null)
    // Idle feet should not pivot as a drone circles the pilot.
    let heading=go?Math.atan2(x,z):m.yaw
    // Assist only inside melee range. Never auto-walk or fire for the player.
    if(!m.action&&(kind==='punch'||kind==='kick')){
      if(d<=attacks[kind].reach+.8)heading=aim
      const delta=Math.atan2(Math.sin(heading-m.yaw),Math.cos(heading-m.yaw))
      if(Math.abs(delta)<.26||d>attacks[kind].reach+.8){
        m.act(kind);this.queued=null
        // Plant the support foot before attacking, including after a sprint.
        m.vx=m.vz=0
      }else if(this.queued)this.queued.until=this.time+.12
    }
    if(m.action)heading=m.yaw
    const ox=p.x,oz=p.z
    const contact=m.update(p,dt,{heading,speed:go?Math.min(n,1)*4.3:0})
    const travel=Math.hypot(p.x-ox,p.z-oz)
    this.moving=travel/dt>.18
    this.walk=(this.walk+travel/this.stride)%1
    if(contact)this.impact(contact)
    if(this.kills===goal){this.result='won';return}
    for(const f of this.foes){
      const d=Math.max(.001,distance(f,p)),u=(p.x-f.x)/d,v=(p.z-f.z)/d
      // A melee-only pilot needs enemies to enter the 4.4 unit punch radius.
      const speed=d>3.45?2+this.kills*.13:d<2.75?-2.5:0
      const strafe=(f.id%2?-1:1)*(d>5?1.06:.78)
      f.x+=(u*speed+v*strafe)*dt;f.z+=(v*speed-u*strafe)*dt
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
        if(!this.hit){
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
  pose(){
    const m=this.motor
    if(m.action)return {mode:m.action,t:attackPhase(m.action,m.age)}
    return this.moving?{mode:'walk',t:this.walk}:{mode:'idle',t:this.time/3.2}
  }
}
