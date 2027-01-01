// Distances in arena units. The same controller drives the turntable and training.
export const sat=x=>Math.max(0,Math.min(1,x))
const {sin,cos,hypot,atan2,PI}=Math
const ease=x=>sat(x)**2*(3-2*sat(x))
const duration={punch:.42,kick:.65,hit:.29,fall:1.76,slash:.42,break:3}
export class Motion {
 constructor(yaw=0){
 Object.assign(this,{yaw,vx:0,vz:0,y:0,vy:0,land:0,prep:0,guard:0,jet:0,brake:0,pace:0,phase:0,action:'',age:0,feet:[],next:1,turn:0})
 }
 get locked(){return ['hit','fall','break'].includes(this.action)}
 act(name){
 if(this.locked&&name!=='break'||this.action&&!['hit','fall','break'].includes(name))return false
 this.action=name;this.age=0
 if(this.locked)this.prep=0
 return true
 }
 jump(){if(!this.action&&!this.prep&&!this.y&&!this.land)this.prep=.115}
 update(p,dt,{heading=this.yaw,speed=0,back=false,block=false,dash=false,melee}={}){
 const blend=n=>1-Math.exp(-dt*n)
 const prev=this.age,weapon=this.action==='melee'?melee:null
 this.age+=dt
 // Snap only the melee clock at exact frame boundaries after accumulated substeps.
 if(weapon){
 if(Math.abs(this.age-weapon.impact)<1e-10)this.age=weapon.impact
 if(Math.abs(this.age-weapon.duration)<1e-10)this.age=weapon.duration
 }
 if(this.age>=(weapon?.duration??duration[this.action])&&this.action!=='break')this.action=''
 if(this.locked){speed=0;block=dash=false;heading=this.yaw}
 if(this.action==='kick'||this.action==='punch'||weapon)speed=0
 if(this.prep>0){this.prep=Math.max(0,this.prep-dt);if(!this.prep)this.vy=10.6}
 this.land=Math.max(0,this.land-dt)
 if(this.y||this.vy){
 this.vy-=dt*(dash?4:25)
 if(dash)this.vy=Math.max(1.8,this.vy)
 this.y+=dt*this.vy
 if(this.y<=0){this.y=this.vy=0;this.land=.24}
 }
 this.guard+=(+(block&&!this.action&&!dash&&!this.y)-this.guard)*blend(20)
 this.jet+=(+dash-this.jet)*blend(24)
 const delta=atan2(sin(heading-this.yaw),cos(heading-this.yaw))
 this.turn=Math.sign(delta)*Math.min(Math.abs(delta),dt*(dash?15:9))
 this.yaw+=this.turn
 const old=hypot(this.vx,this.vz)
 const target=speed*(back?-1:1)*(dash?1:Math.max(0,cos(delta)))
 const a=blend(dash?32:old>8||!speed||Math.abs(delta)>1?24:11)
 this.vx+=(sin(this.yaw)*target-this.vx)*a
 this.vz+=(cos(this.yaw)*target-this.vz)*a
 if(hypot(this.vx,this.vz)<.04)this.vx=this.vz=0
 p.x+=this.vx*dt;p.z+=this.vz*dt
 const radius=hypot(p.x,p.z)
 if(radius>22&&!p.preview){p.x*=22/radius;p.z*=22/radius}
 const dx=p.x-(this.x??p.x),dz=p.z-(this.z??p.z)
 this.x=p.x;this.z=p.z
 const v=hypot(dx,dz)/Math.max(.001,dt)
 this.brake+=(sat((old-v)*.8+old/8*(speed===0||Math.abs(delta)>1))-this.brake)*blend(16)
 this.pace+=(sat(v/7)-this.pace)*blend(18)
 this.step(p,dt,dx/dt||0,dz/dt||0)
 const contact=weapon?.impact??{kick:.31,punch:.175,slash:.22}[this.action]
 return prev<contact&&this.age>=contact?this.action:null
 }
 step(p,dt,vx,vz){
 const v=hypot(vx,vz),air=this.y>0||this.jet>.075
 const stride=this.stride??1
 const goal=k=>{
 const width=this.stance?.[k<0?0:1]??.57
 return {x:p.x+k*(width*cos(this.yaw)-.16*stride*sin(this.yaw)),z:p.z-k*(width*sin(this.yaw)+.16*stride*cos(this.yaw))}
 }
 if(!this.feet.length||air||this.airborne){
 this.feet=[-1,1].map(k=>({k,...goal(k),lift:0}))
 this.airborne=air;return
 }
 const error=f=>hypot(goal(f.k).x-f.x,goal(f.k).z-f.z)
 let f=this.feet.find(a=>a.u!=null)
 if(!f){
 const [a,b]=this.feet
 f=error(a)>error(b)+.18?a:error(b)>error(a)+.18?b:this.feet.find(a=>a.k===this.next)
 if(error(f)<(v>.25?.085:.20))return
 Object.assign(f,{u:0,landing:null,startX:f.x,startZ:f.z,len:stride*Math.max(.138,.242-.015*v),amp:stride*(.13+.43*sat(v/7))})
 this.next=-f.k
 }
 f.u=sat(f.u+dt/f.len)
 // Commit the landing before contact. A change of heading is taken up by the next foot.
 const w=ease(f.u),g=goal(f.k),lead=(1.45-f.u)*f.len
 const target=f.landing||{x:g.x+vx*lead,z:g.z+vz*lead}
 if(f.u>=.74)f.landing=target
 f.x=f.startX*(1-w)+target.x*w
 f.z=f.startZ*(1-w)+target.z*w
 f.lift=sin(PI*f.u)**2*f.amp
 this.phase=(f.k===1?PI:0)+PI*f.u
 if(f.u===1){f.u=null;f.lift=0}
 }
 pose(){
 const u=this.age/(duration[this.action]||1),is=n=>this.action===n
 return {phase:this.phase,pace:this.pace,dash:this.jet,guard:this.guard,
 slash:is('slash')?u:0,attack:is('punch')||is('slash')?u:0,kick:is('kick')?u:0,
 hit:is('hit')?sin(PI*Math.sqrt(u)):0,
 fall:is('fall')?ease(u/.24)*(1-ease((u-.56)/.44)):0,
 debris:is('break')?this.age:0,brake:this.brake,
 air:sat(this.y*2),squat:this.prep?sin(this.prep/.115*PI):sin(this.land/.24*PI)}
 }
}

// Positive pitch raises the toe on approach. Both ends settle flat with zero slope.
export function stridePitch(u,back){
 if(u==null||u<=0||u>=1)return 0
 return (back?-1:1)*sin(PI*u)**2*(.12-.72*cos(PI*u))
}
