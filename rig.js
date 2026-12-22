import {solveArm,solveLeg} from './limb-fit.js'
import {bandPose} from './frame.js'
import {sweep} from './fit.js'
import {buildParts} from './red.js'
export function assemble(colors,armor){
 const layers=new Map()
 return index=>{
 const raw=(index+8)%8, key=armor?Math.min(raw,8-raw):raw
 if(!layers.has(key)){
 const reverse=key>0&&key<4,view=Math.min(key,8-key)
 layers.set(key,{parts:(armor||buildParts)([0,.66,1,.66,0][view],view>2,reverse,colors),side:Math.sin(view*Math.PI/4),depth:Math.cos(view*Math.PI/4),reverse})
 }
 return armor?{...layers.get(key),reverse:raw>0&&raw<4}:layers.get(key)
 }
}
const {sin,cos,PI,atan2,hypot}=Math
const clamp=x=>Math.max(0,Math.min(1,x))
const pulse=x=>sin(PI*clamp(x))
export function animate(g,model,height,state){
 const {phase,t,pace,dash,attack,aim,recoil,hit,index}=state
 const {parts:p,reverse}=state.solid?{parts:{cap:true},reverse:false}:model(index)
 const {feet,bearing,kick,fall,debris,air,squat,brake,guard:block}=state
 const mirror=reverse?-1:1,s=-mirror*sin(bearing),c=cos(bearing)
 const chamber=pulse(kick)**1.1,extend=pulse((kick-.28)/.43)**1.4
 const crouch=82*squat+52*brake+60*block+95*fall

 const run=pace*(1-dash),sprint=clamp((pace-.55)/.45)
 const slash=sweep(state.slash||0)
 const punch=pulse((attack-.15)/.65)**1.5,wind=pulse(attack/.33),guard=pulse(attack)
 const dip=crouch+run*(28+16*sprint+13*cos(2*phase))+32*guard+hit*18+dash*65
 const lean=.26*squat-.21*brake+.16*block-.32*chamber+run*.17+dash*.54+punch*.26-wind*.12-hit*.35+aim*.045
 const fit=model.fit?.(),near=mirror,span=fit?.span??(p.cap?147:111)
 const leg=fit?.leg??530,upper=leg*(fit?.knee??.5),lower=leg-upper
 const frame=fit&&(state.solid||model.frame?.())
 const armLength=fit?.arm??145,torso=fit?.torso??890-leg
 const pelvis=fit?.pelvis??72,shoulderDrop=fit?.shoulder??(frame?0:41)
 const humerus=2*armLength*(fit?.elbow??.5),forearm=2*armLength-humerus

 let center=-74-leg+dip-dash*108
 // Lower the pelvis to respect the measured leg reach when a foot trails.
 for(const f of feet)center=Math.max(center,-84-f.lift-Math.sqrt(Math.max(330**2,leg**2-f.forward**2-(f.side-f.k*pelvis)**2)))
 if(state.solid&&fit?.rigid&&!air&&!dash){
  const sway=run*sin(phase)*(1-block)
  for(const f of feet){
   if(chamber>0&&f.k===near)continue
   const dx=f.side-f.k*pelvis-sway*13
   const reach=Math.sqrt(Math.max(0,(leg-.05)**2-dx**2-f.forward**2))
   if(reach>leg*.44)center=Math.max(center,-84-f.lift+f.k*sway*7-reach)
  }
 }
 let serial=0

 // Axes are lateral, vertical (down), forward. Project depth onto the floor.
 const project=(x,y,z)=>{
  const pt=[x*c-z*s,y+.19*(z*c+x*s)]
  if(state.solid)pt.xyz=[x*mirror,-y,z]
  return pt
 }
 function draw(name,[x,y],angle=0,sx=1,sy=1,k=0){
 g.save()
 if(debris){
 const n=++serial,dx=sin(n*47)*510+x*.65,vy=350+240*cos(n*11)
 const floor= -75-35*cos(n*4)
 const land=(vy+Math.sqrt(vy**2+4200*Math.max(0,floor-y)))/2100
 const u=Math.min(land,debris)
 x+=dx*u;y=debris<land?y-vy*u+1050*u*u:floor-75*Math.abs(sin((debris-land)*14))*Math.exp(-5*(debris-land))
 angle+=u*9*sin(n*22)
 }
 g.translate(x,y);g.rotate(angle);g.scale(sx,sy);p[name](g,k*mirror);g.restore()
 }
 function bone(name,a,b,length,k){
 const x=b[0]-a[0],y=b[1]-a[1]
 draw(name,a,atan2(-x,y),1,Math.max(.13,hypot(x,y)/length),k)
 }
 function joint([x,y],r){
 if(debris)return
 if(frame){
  const size=r*2.26
  g.drawImage(r>26&&r!==34?frame.leg:frame.arm,x-size/2,y-size/2,size,size)
  g.beginPath();g.arc(x,y,r*.52,0,PI*2);g.fillStyle='#1a2532';g.fill()
  g.beginPath();g.arc(x,y,r*.29,0,PI*2);g.fillStyle='#8997a3';g.fill()
  return
 }
 g.fillStyle='#14141c';g.beginPath();g.arc(x,y,r,0,PI*2);g.fill()
 g.fillStyle='#41404c';g.beginPath();g.arc(x-3,y-3,r*.68,0,PI*2);g.fill()
 }
 g.save();g.scale((reverse?-1:1)*height/1168,height/1168)
 g.translate(-fall*510,-fall*140)
 g.rotate(fall*1.48)
 const arms=[],legs=[]
 for(let k of [-1,1]){
 const f=feet.find(v=>v.k===k*mirror)
 const q=phase+(k>0?PI:0),rise=f.lift/120
 const sway=run*mirror*sin(phase)*(1-air)*(1-block)
 const hip=project(k*pelvis+sway*13,center-k*sway*7,0)
 const kicking=k===near?chamber:0,reach=k===near?extend:0
 let forward=f.forward*(1-kicking)-dash*(k===near?95:252)+reach*480+air*(k===near?85:-105)*(1-dash)
 let footY=-84-f.lift-dash*(k===near?192:301)-air*(k===near?195:95)*(1-dash)-kicking*320-reach*175
 let lateral=f.side*mirror
 if(state.solid&&kicking>0){
  // The target travels from the planted foot, through a chamber, to a
  // point just short of full extension. Keep both links at their own length.
  const clear=(fit?.clearance??100)/100
  const reset=-84-f.lift
  lateral+=k*23*clear*kicking
  forward=f.forward*(1-kicking)+leg*(.19*kicking*(1-reach)+.977*reach)
  footY=reset+(center+leg*.39-reset)*kicking*(1-reach)+(center+leg*.075-reset)*reach
  const radius=hypot(forward,footY-center,lateral-k*pelvis)||1
  const factor=Math.max((Math.abs(upper-lower)+.1)/radius,Math.min(1,leg/radius))
  forward*=factor;footY=center+(footY-center)*factor
  lateral=k*pelvis+(lateral-k*pelvis)*factor
 }
 const ankle=project(lateral,footY,forward)
 // Exact camera projection of the sole, including perspective.
 const weight=(1-kicking)*(1-air)*(1-dash)
 ankle[0]+=(mirror*f.px-ankle[0])*weight
 ankle[1]+=(f.py+footY-ankle[1])*weight
 const dy=footY-center,L=Math.max(1,hypot(dy,forward))
 const distance=Math.max(1,hypot(L,lateral-k*pelvis))
 const ratio=(upper**2-lower**2+distance**2)/(2*distance**2)
 const fraction=state.solid&&kicking>0?ratio:clamp(ratio)
 const bend=Math.sqrt(Math.max(0,upper**2-(fraction*distance)**2))
 const knee=project(k*pelvis+(lateral-k*pelvis)*fraction,center+dy*fraction-forward*bend/L,forward*fraction+dy*bend/L)
 legs.push({k,hip,knee,ankle,rise:rise+reach*2,pitch:(f.pitch||0)-(state.solid?reach*.32:0),depth:k*s*105+forward*c*.7})
 const twist=cos(q)*run*mirror*(state.back?-1:1)*(1-air)*(1-aim)*(1-block)
 const shoulderF=(torso-(frame?shoulderDrop:49))*sin(lean)+twist*24,shoulderY=center-(torso-shoulderDrop)*cos(lean)+sin(t*2.7)*4+k*sway*9
 const anchor=state.solid?Math.max(shoulderY,center-(torso-55)*cos(lean)):shoulderY
 const shoulder=project(k*span,anchor,shoulderF)
 const point=k===near?aim*(1-clamp(guard*3))*(1-dash):0
 let a=.05+(state.solid?0:k*.115*s**4*(1-run))+sin(t*2.7+(state.solid?0:k))*.04+cos(q)*run*.75*mirror*(state.back?-1:1)
 let b=a*.65+run*.96+.1
 a+=(1.45-recoil*.28-a)*point
 b+=(1.67+recoil*.27-b)*point
 a+=k===near?1.50*punch-.7*wind:.3*guard
 b+=k===near?1.48*guard+.45*wind:1.85*guard
 if(k===near){a-=.48*slash;b-=.92*slash}
 a=a*(1-dash)-dash*(.88+k*.27);b=b*(1-dash)-dash*.7
 const cover=Math.max(block,chamber*.72)
 a+=(.68-a)*cover-air*.55+brake*.32
 b+=(2.8-b)*cover+air*.54+brake*.72
 const spread=1-(k===near?slash*1.75:0)-point*.85-guard*.8-cover*1.8+air*.6
 const clearance=state.solid?(fit?.clearance??100)/100:0
 const space=clearance*(chamber*39+block*24+point*12)
 const elbow=project(k*(span+28*spread+space),anchor+humerus*cos(a),shoulderF+humerus*sin(a))
 const wrist=project(k*(span+59*spread+space*.8),anchor+humerus*cos(a)+forearm*cos(b),shoulderF+humerus*sin(a)+forearm*sin(b))
 arms.push({k,shoulder,elbow,wrist,b,point,depth:k*s*125+c*(sin(a)+sin(b))*96})
 }
 if(state.solid){
  if(fit?.rigid){
   for(const arm of arms)solveArm(arm,humerus,forearm)
   for(const leg of legs)solveLeg(leg,upper,lower)
  }
  g.restore()
  state.solid({arms,legs,state,center,lean,mirror,torso,near,slash})
  return
 }
 function footAngle({rise,pitch}){return s*(pitch*(1-air)-Math.max(0,rise-1)*.64-dash*.77)}
 function jet(leg){
 if(dash<.035)return
 g.save();g.translate(...leg.ankle);g.rotate(footAngle(leg))
 g.translate(-36*s,78);g.globalAlpha=dash
 const end=(150+13*sin(42*t+leg.k))*dash
 const flame=g.createLinearGradient(0,0,0,end)
 flame.addColorStop(0,'white');flame.addColorStop(.23,'#87ffff');flame.addColorStop(1,'#19adff00')
 g.fillStyle=flame;g.shadowColor='#24e5ff';g.shadowBlur=10
 g.beginPath();g.moveTo(-28,0);g.lineTo(28,0);g.lineTo(0,end);g.fill()
 g.restore()
 }
 function drawLeg({k,hip,knee,ankle,rise,pitch}){
 joint(hip,39);bone('thigh',hip,knee,263,k);joint(knee,29);bone('shin',knee,ankle,260,k)
 draw('foot',ankle,footAngle({rise,pitch}),1,1,k)
 }
 function arm({k,shoulder,elbow,wrist,b,point}){
 joint(shoulder,34);bone('upper',shoulder,elbow,145,k);joint(elbow,23);bone('lower',elbow,wrist,145,k)
 const angle=atan2(-wrist[0]+elbow[0],wrist[1]-elbow[1])
 const closer=p.cap?1+.22*c*sin(b):1
 draw('fist',wrist,angle,k*closer,closer*(p.cap?1:1-.33*Math.abs(c*sin(b))),k)
 if(p.cap)draw('cap',shoulder,Math.sin(b)*s*.21,k,1,k)
 if(fit&&state.slash&&p.blade&&k===near){
  const grip=project(k*134,center-59,-50)
  const weight=Math.min(1,state.slash/.2,(1-state.slash)/.2)
  const hand=[wrist[0]-40*sin(angle),wrist[1]+40*cos(angle)]
  const pivot=grip.map((v,i)=>v+(hand[i]-v)*weight)
  const rest=-s*(.78+.12*dash+.08*sin(phase)*run)-k*c*.16
  draw('blade',pivot,rest+weight*(k*(1.65-1.42*slash)-rest),1,.68+.32*s,k)
 }
 if(recoil*point>.04){
 g.save();g.translate(...wrist);g.rotate(angle);g.translate(0,74);g.globalAlpha=recoil*point;g.shadowBlur=17;g.shadowColor='#4efaff';g.fillStyle='#eaffff'
 g.beginPath();g.moveTo(-18,0);g.lineTo(0,104);g.lineTo(18,0);g.lineTo(0,-30);g.fill();g.restore()
 }
 }
 const far=a=>s>.1?a.k===-1:a.depth<0
 legs.sort((a,b)=>a.depth-b.depth)
 arms.sort((a,b)=>a.depth-b.depth)
 const mount=project(0,center-torso*cos(lean)+4*sin(t*2.7),torso*sin(lean))
 const pack=()=>draw('pack',mount,-lean*s)
 function blades(front){
  if(!p.blade)return
  for(const k of [-1,1]){
   if(fit&&state.slash&&k===near)continue
   if((k*s-.48*c>0)!==front)continue
   const mount=project(k*134,center-59,-50)
   draw('blade',mount,-s*(.78+.12*dash+.08*Math.sin(phase)*run)-k*c*.16,1,.68+.32*s,k)
  }
 }
 if(p.pack&&c>=0)pack()
 blades(false)
 legs.forEach(jet)
 if(frame&&!debris){
  // Recessed crossbeam ends sit under the rotating shoulder pads.
  for(const {shoulder} of arms){
   const dx=shoulder[0]-mount[0],dy=shoulder[1]-mount[1]
   g.save();g.translate(...mount);g.rotate(atan2(-dx,dy))
   g.drawImage(frame.spar,-37,-10,74,hypot(dx,dy)+28);g.restore()
  }
  g.save();g.translate(...mount);g.rotate(-lean*s)
  g.drawImage(frame.collar,-43,-54,86,110);g.restore()
 }else if(p.armature&&!debris){
  g.save();g.lineCap='round';g.lineWidth=37;g.strokeStyle='#17212c'
  g.beginPath()
  for(const a of arms){
   g.moveTo(...mount);g.lineTo(...a.shoulder);g.lineTo(...a.elbow);g.lineTo(...a.wrist)
  }
  for(const a of legs){
   g.moveTo(0,center);g.lineTo(...a.hip);g.lineTo(...a.knee);g.lineTo(...a.ankle)
  }
  g.moveTo(...mount);g.lineTo(mount[0],mount[1]-102)
  g.stroke();g.restore()
 }
 arms.filter(a=>far(a)&&!(block>.1&&c>.3)).forEach(arm)
 legs.forEach(drawLeg)
 const body=(y)=>project(0,center-y*cos(lean)+4*sin(t*2.7),y*sin(lean))
 const spine=body(torso*.4722),neck=body(torso)
 if(frame){
  const sec=cos(lean),depth=sin(lean)*s
  const pitch=atan2(-depth,sec),stretch=hypot(depth,sec)
  const poses={}
  for(const name of ['core','belt','chest']){
   const {at,height:h}=bandPose(name,torso)
   const anchor=body(at),width=1-s*(name==='belt'?.29:.13)
   poses[name]=[anchor,pitch,width,h*stretch/({core:140,belt:158,chest:196}[name])]
   if(!debris){
    const y=name==='core'?-.63:-.06
    const w=frame[name].width*width
    g.save();g.translate(...anchor);g.rotate(pitch)
    g.drawImage(frame[name],-w/2,h*stretch*y,w,h*stretch*(name==='core'?1.32:1.13))
    g.restore()
   }
  }
  for(const name of ['core','belt','chest'])draw(name,...poses[name])
 }else{
 if(!debris){g.save();g.lineCap='round';g.strokeStyle='#171724';g.lineWidth=49
 g.beginPath();g.moveTo(0,center-49);g.lineTo(...spine);g.lineTo(...body(242));g.stroke();g.restore()}
 draw('core',spine,-lean*s*.78)
 draw('belt',[0,center-104],0,1-.32*s)
 draw('chest',neck,-lean*s,1-.08*s,(1-.13*Math.abs(c*lean))*torso/360)
 }
 // Rotate around the socket, keeping the neck embedded in the chest.
 const tilt=-s*lean*.27+.028*sin(t*2.7)+hit*.17
 const lift=frame?134:p.cap?148:182
 draw('head',[neck[0]+lift*sin(tilt),neck[1]-lift*cos(tilt)],tilt)
 if(p.pack&&c<0)pack()
 blades(true)
 arms.filter(a=>!far(a)||block>.1&&c>.3).forEach(arm)
 if(debris&&debris<.64){
 g.globalCompositeOperation='lighter'
 for(let n=0;n<32;n++){
 const r=debris*(680+430*sin(n*4))
 g.fillStyle=n%2?'#ff913a':'#fff6a5';g.globalAlpha=1-debris/.64
 g.beginPath();g.arc(r*sin(n*11),-580+r*cos(n*11)+620*debris**2,7+20*(1-debris/.64),0,PI*2);g.fill()
 }
 }
 g.restore()
}
