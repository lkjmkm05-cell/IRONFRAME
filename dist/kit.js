import {loadout,sweep} from './fit.js'
import {alignEdges} from './edges.js'
import {partIndex,profileStart} from './profile.js'
const {min,max,hypot,atan2,cos,sin,PI}=Math
export const labels=['머리','목','골반',...['왼쪽','오른쪽'].flatMap(s=>['어깨','팔꿈치','손목','손끝','고관절','무릎','발목','발끝'].map(n=>s+' '+n))]
export const bones=[[1,0],[1,2],...[3,11].flatMap(i=>[[i,i+1],[i+1,i+2],[i+2,i+3],[i+4,i+5],[i+5,i+6],[i+6,i+7]])]
export const parts=['머리','몸통',...['왼쪽','오른쪽'].flatMap(s=>['위팔','아래팔','손','허벅지','종아리','발'].map(n=>s+' '+n)),'무장 A','무장 B']
export const colors=parts.map((_,i)=>'hsl('+((i*137+55)%360)+' 85% 60%)')
const len=(a,b)=>hypot(a[0]-b[0],a[1]-b[1])
const angle=(a,b)=>atan2(b[1]-a[1],b[0]-a[0])
export function draft(p){
 const [x,y,w,h]=p.bounds
 const pt=(a,b)=>[x+w*a,y+h*b]
 const joints=[pt(.5,.055),pt(.5,.18),pt(.5,.5)]
 for(const k of [-1,1]){
 const side=(d,b)=>pt(.5+k*d,b)
 function follow(d,b,r,vertical){
 const [a,c]=side(d,b),hits=[]
 for(let j=-Math.round(r*h);j<=r*h;j++){
 const u=Math.round(a+(vertical?0:j)),v=Math.round(c+(vertical?j:0))
 if(u>=0&&u<p.w&&p.mask[v*p.w+u])hits.push(j)
 }
 const off=hits.length?hits[hits.length>>1]:0
 return [a+(vertical?0:off),c+(vertical?off:0)]
 }
 joints.push(side(min(.2,.14*h/w),.22),follow(.28,.24,.16,true),follow(.42,.25,.19,true),follow(.48,.25,.18,true),
 side(min(.13,.1*h/w),.5),follow(.117,.7,.105,false),follow(.155,.905,.12,false),follow(.166,.97,.095,false))
 }
 return {edges:true,joints,paint:new Uint8Array(p.w*p.h),mount:[5,13],bend:[1,1]}
}
// Assign each foreground pixel to a bone capsule. Painted corrections take priority.
export function split(p,d){
 const ids=new Uint8Array(p.w*p.h),count=new Uint32Array(parts.length)
 const edges=bones.map(([i,j],n)=>{
 const [x,y]=d.joints[i],[a,b]=d.joints[j],dx=a-x,dy=b-y
 return {x,y,dx,dy,l:1/(dx*dx+dy*dy||1),weight:n===1?.48:n===0?.74:1}
 })
 for(let i=0;i<ids.length;i++){
 if(!p.mask[i])continue
 let id=0,best=Infinity
 for(let n=0;n<edges.length;n++){
 if(partIndex(d.profile,n)!==n)continue
 const e=edges[n],x=i%p.w-e.x,y=(i/p.w|0)-e.y,t=max(0,min(1,(x*e.dx+y*e.dy)*e.l))
 const score=((x-t*e.dx)**2+(y-t*e.dy)**2)*e.weight
 if(score<best){best=score;id=n+1}
 }
 ids[i]=id
 }
 const result=d.edges&&p.raw?.data?alignEdges(ids,p.w,p.h,p.raw.data,p.bounds[3]):ids
 for(let i=0;i<result.length;i++)if(result[i]){
  if(d.paint[i])result[i]=partIndex(d.profile,d.paint[i]-1)+1
  count[result[i]-1]++
 }
 return {ids:result,count}
}
export function compile(p,d){
 const {ids,count}=split(p,d),j=d.joints
 const box=parts.map(()=>[p.w,p.h,0,0])
 for(let i=0;i<ids.length;i++)if(ids[i]){
 const b=box[ids[i]-1],x=i%p.w,y=i/p.w|0
 b[0]=min(x,b[0]);b[1]=min(y,b[1]);b[2]=max(x,b[2]);b[3]=max(y,b[3])
 }
 const slices=box.map(([x,y,r,b],n)=>{
 if(count[n]<4)return null
 const c=document.createElement('canvas'),w=c.width=r-x+1,h=c.height=b-y+1,g=c.getContext('2d')
 const img=g.createImageData(w,h)
 for(let u=0;u<w*h;u++){
 const i=x+u%w+(y+(u/w|0))*p.w
 if(ids[i]===n+1)img.data.set(p.raw.data.subarray(i*4,i*4+4),u*4)
 }
 g.putImageData(img,0,0)
 const [a,z]=bones[n]||[d.mount[n-14],d.mount[n-14]+1]
 return {c,area:count[n],x:x-j[a][0],y:y-j[a][1],theta:angle(j[a],j[z]),length:max(1,len(j[a],j[z]))}
 })
 if(profileStart(d.profile)){
  for(let n=2;n<14;n++)slices[n]=slices[partIndex(d.profile,n)]
 }
 return {roles:d.roles,borrow:d.borrow||[],profile:d.profile,slices,j,h:p.bounds[3],bottom:p.bounds[1]+p.bounds[3],mount:d.mount,bend:d.bend||[1,1]}
}
// Compare normalized areas once at registration, never during animation.
export function linkView(root,view){
 if(!view)return null
 const slices=view.slices.map((s,n)=>{
  if(n<2||n>=14)return s
  const mode=view.borrow?.[partIndex(view.profile,n)]
  if(mode==='base')return null
  const base=root.slices[n]
  if(!s||!base||mode==='photo')return s
  return s.area*root.h**2 < .18*base.area*view.h**2 ? null : s
 })
 return {...view,slices}
}
export function drawKit(g,kit,H,state){
 const {bearing:b,feet,pace,phase,squat,brake,guard,attack,kick,hit,fall,air,dash,aim,recoil,debris,t,back}=state
 const root=kit.main,J=root.j,U=1168/root.h,S=sin(b),C=cos(b)
 const index=state.index??((Math.round(b*4/PI)%8+8)%8)
 const skin=kit.views[index]||root
 const gear=skin.gear||loadout(root,skin),mounts=gear.mounts
 const slash=state.slash||0,arc=sweep(slash),active=slash?gear.cut:1
 const pulse=u=>sin(PI*max(0,min(1,u)))
 const punch=pulse((attack-.1)/.66),lift=pulse(kick),extend=pulse((kick-.27)/.45)
 const lean=.16*pace+.43*dash+.23*punch-.25*lift+.21*squat-.25*hit-.18*brake
 const torso=len(J[1],J[2])*U
 const legs=feet.map(f=>{
 const k=f.k,i=k<0?3:11
 const upper=len(J[i+4],J[i+5])*U,lower=len(J[i+5],J[i+6])*U
 const sole=max(12,(root.bottom-J[i+6][1])*U)
 const firing=k===1?extend:0,raise=k===1?lift:0
 const z=f.forward*(1-raise)-dash*(k===1?115:225)+firing*(upper+lower)*.87
 const y=-sole-f.lift-air*(k===1?132:68)-dash*205-raise*(upper+lower)*.61-firing*(upper+lower)*.34
 const side=(J[i+4][0]-J[2][0])*U
 const hipOffset=(J[i+4][1]-J[2][1])*U
 return {sole,k,i,upper,lower,side,hipOffset,z,y,f,firing,depth:-k*S}
 }).sort((a,b)=>a.depth-b.depth)
 let center=max(...legs.map(l=>-l.sole-l.hipOffset-.97*(l.upper+l.lower)))
 center+=pace*(28+12*cos(phase*2))+squat*85+brake*42+guard*50+hit*28+dash*38+fall*80
 const neck=[S*torso*sin(lean)-C*active*arc*torso*.12,center-torso*cos(lean)+3*sin(t*3)+.17*C*torso*sin(lean)]
 const pelvis=[0,center],targets=[],anchors={}
 function put(n,a,z){
 targets[n]=[a,z]
 }
 put(1,neck,pelvis)
 const head=len(J[0],J[1])*U
 put(0,neck,[neck[0]+head*S*lean*.32,neck[1]-head])
 for(const l of legs){
 const {i,k,upper:A,lower:B,side,hipOffset,z,y,f,firing}=l
 const hip=[side*C,center+hipOffset-.17*S*side]
 const ankle=[f.px+S*(z-f.forward),y+f.py+.17*C*(z-f.forward)]
 const dy=y-center-hipOffset,L=max(1,hypot(dy,z)),along=max(-A,min(A,(A*A-B*B+L*L)/(2*L)))
 const bend=root.bend[k<0?0:1]*Math.sqrt(max(0,A*A-along*along))
 const knee=[hip[0]+(ankle[0]-hip[0])*along/L+S*bend*dy/L,hip[1]+(ankle[1]-hip[1])*along/L-bend*z/L+.17*C*bend*dy/L]
 const n=k<0?2:8
 put(n+3,hip,knee);put(n+4,knee,ankle)
 const toe=len(J[i+6],J[i+7])*U,tilt=(skin.profile&&skin.slices[n+5]?S*1.02:0)+S*(dash*.86+firing*1.24-(f.pitch||0)*(1-air))
 put(n+5,ankle,[ankle[0]+toe*sin(tilt),ankle[1]+toe*cos(tilt)])
 const x=(J[i][0]-J[1][0])*U,h=(J[i][1]-J[1][1])*U
 const swing=-k*cos(phase)*pace*(back?-1:1)*(1-air)*(1-guard)*(1-aim)*(1-dash)
 const shoulder=[neck[0]+x*C-h*S*sin(lean)+S*swing*23,neck[1]+h*cos(lean)-.17*S*x+k*sin(phase)*pace*8]
 const reach=max(k===active?punch:0,k===gear.shoot?aim*(1-guard)*(1-dash)*(1-pulse(attack)):0)
 const cover=max(guard,lift*.72,k!==active?pulse(attack):0)
 let a=(.1-k*cos(phase)*pace*.79*(back?-1:1))*(1-dash)-dash-.34*air
 let v=a*.6+.28+pace*.79+air*.5
 a+=(1.52-recoil*.38-a)*reach;v+=(1.61-v)*reach
 a+=(.75-a)*cover;v+=(2.73-v)*cover
 const cut=k===active?arc:0
 a-=.47*cut;v-=.87*cut
 function arm(p,r,q,spread){return [p[0]+r*(S*sin(q)+k*C*spread),p[1]+r*(cos(q)+C*sin(q)*.23)]}
 const elbow=arm(shoulder,len(J[i],J[i+1])*U,a,.19-.36*cut)
 const wrist=arm(elbow,len(J[i+1],J[i+2])*U,v,.12-cover*.55-.48*cut)
 put(n,shoulder,elbow);put(n+1,elbow,wrist);put(n+2,wrist,arm(wrist,len(J[i+2],J[i+3])*U,v,.05))
 anchors[i+2]=n+2
 }
 g.save();g.scale(H/1168,H/1168);g.translate(-fall*510,-fall*135);g.rotate(fall*1.48)
 if(!debris){
 g.strokeStyle='#25303a';g.lineCap='round'
 for(const [a,z] of targets){
 g.lineWidth=max(14,min(45,len(a,z)*.31))
 g.beginPath();g.moveTo(...a);g.lineTo(...z);g.stroke()
 }
 for(const i of [2,8,5,11]){
 const a=targets[i][0],p=i===2||i===8?neck:pelvis
 g.lineWidth=35;g.beginPath();g.moveTo(...p);g.lineTo(...a);g.stroke()
 }
 }
 function paint(n){
 const weapon=n>=14,source=skin.slices[n]?skin:root,s=source.slices[n]
 if(!s)return
 const [a,z]=targets[weapon?(anchors[source.mount[n-14]]??1):n]
 const ratio=1168/source.h

 g.save()
 g.translate(...a)
 if(debris){
 const vy=240+sin(n*12)*190,floor=-95-a[1],end=(vy+Math.sqrt(vy*vy+4000*max(0,floor)))/2000,u=min(end,debris)
 g.translate(u*(sin(n*7)*510+a[0]*.65),1000*u*u-vy*u);g.rotate(u*cos(n*33)*8)
 }
 g.rotate(angle(a,z))
 if(weapon&&gear.blade===n-14&&active)g.rotate(arc*(active*C+.45*S)*.78)
 if(!weapon)g.scale(max(.18,min(2.1,len(a,z)/s.length/ratio)),1)
 g.rotate(-s.theta);g.scale(ratio,ratio)
 g.drawImage(s.c,s.x,s.y);g.restore()
 }
 for(const l of legs){
 const n=l.k<0?2:8
 if(dash>.03&&!debris){
 const [x,y]=targets[n+5][1]
 g.save();g.fillStyle='#8affff';g.globalAlpha=dash;g.beginPath();g.moveTo(x-25,y);g.lineTo(x+25,y);g.lineTo(x-120*S,y+dash*(140+18*sin(t*40)));g.fill();g.restore()
 }
 ;[n+3,n+4,n+5].forEach(paint)
 }
 const inFront=l=>slash&&pulse(slash)>.28&&l.k===active||l.depth>.02||Math.abs(l.depth)<=.02&&C>=0
 const arm=l=>{let n=l.k<0?2:8;[n,n+1,n+2].forEach(paint);mounts.forEach((m,i)=>{if(m===l.i+2)paint(14+i)})}
 legs.filter(l=>!inFront(l)).forEach(arm)
 paint(1);paint(0);mounts.forEach((m,i)=>{if(m===1)paint(14+i)})
 legs.filter(inFront).forEach(arm)
 g.restore()
}
