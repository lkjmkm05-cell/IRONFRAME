import {bearing} from './bearing.js'
import {jointFor} from './gear-joint.js'
import {fitUpper} from './upper-fit.js'
import {matchWidth} from "./proportions.js"
import {buildChains} from './chains.js'
import {photoPart,captured} from './upload.js'
import {photoOptions} from './photo-policy.js'
import {curved} from './curved.js'
import {photoMesh} from './photo-mesh.js'
import * as T from './t.js'
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16))
const light=c=>{const [r,g,b]=rgb(c);return .3*r+.59*g+.11*b}
const chroma=c=>Math.max(...rgb(c))-Math.min(...rgb(c))
function palette(cfg){
 const colors=[]
 for(const opt of Object.values(cfg)){
  const shape=opt?.shape
  if(!shape)continue
  for(const p of [shape,...shape.panels||[]])if(p.color)colors.push(p.color)
 }
 const bright=colors.filter(c=>chroma(c)<55).sort((a,b)=>light(b)-light(a))[0]
 const paint=colors.filter(c=>light(c)>56).sort((a,b)=>chroma(b)-chroma(a))[0]
 return {white:bright||'#c7d1d9',accent:paint||'#6694a7',dark:'#25303b'}
}
// Width of each horizontal cross section in a normalized photo outline.
// Ignore holes, antenna tips and partial silhouettes below a safe width.
export function section(shape,v){
 const hits=[]
 for(const loop of shape?.paths||[])for(let i=0;i<loop.length;i++){
  const [x,y]=loop[i],[a,b]=loop[(i+1)%loop.length]
  if((y>v*1000)!==(b>v*1000))hits.push(x+(a-x)*(v*1000-y)/(b-y))
 }
 return hits.length?clamp((Math.max(...hits)-Math.min(...hits))/1000,.5,1):.88
}
function ratio(s){
 return s?.autoFit?.[0]||s?.box?.[2]/s?.box?.[3]||0
}
export function dimensions(opt,w,h,d){
 const side=opt.views?.[2]||opt.views?.[6],front=opt.shape||opt.views?.[4]
 const diagonal=opt.views?.[1]||opt.views?.[7]||opt.views?.[3]||opt.views?.[5]
 const adjust=(r,target)=>r?1+.6*(clamp(r*h/target,.7,1.35)-1):1
 const depth=ratio(side)||Math.sqrt(Math.max(0,2*(ratio(diagonal)*h)**2-w*w))/h
 return [w*adjust(ratio(front),w),h,d*adjust(depth,d)]
}
// A batch is a rigid part. All its armour, trim and vents share a draw call.
function batch(){
 const xyz=[],colors=[]
 function tri(a,b,c,color,shade=1){
  const col=new T.Color(color).multiplyScalar(shade)
  for(const point of [a,b,c]){xyz.push(...point);colors.push(col.r,col.g,col.b)}
 }
 function loft(rows,color){
  const rings=rows.map(([x,y,z,w,d])=>[[-.32,.5],[.32,.5],[.5,.29],[.5,-.29],[.32,-.5],[-.32,-.5],[-.5,-.29],[-.5,.29]].map(([u,v])=>[x+w*u,y,z+d*v]))
  for(let j=0;j<rings.length-1;j++){
   const a=rings[j],b=rings[j+1]
   for(let i=0;i<8;i++){
    const n=(i+1)%8,f=j===0?1.16:j===rings.length-2?.73:1
    tri(a[i],b[i],b[n],color,f);tri(a[i],b[n],a[n],color,f)
   }
  }
  const top=rings[0],base=rings.at(-1)
  for(let i=1;i<7;i++){
   tri(top[0],top[i],top[i+1],color,1.15)
   tri(base[0],base[i+1],base[i],color,.61)
  }
 }
 function block(x,y,z,w,h,d,c,bevel=.13){
  const a=h*.5,b=a-h*bevel
  loft([[x,y+a,z,w*.8,d*.8],[x,y+b,z,w,d],[x,y-b,z,w,d],[x,y-a,z,w*.82,d*.82]],c)
 }
 function finish(mat){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return new T.Mesh(geo,mat)
 }
 return {loft,block,finish,tri}
}
export function forge(cfg){
 const {white,accent,dark}=palette(cfg),root=new T.Group(),pieces={},fit=cfg.fit||{}
 const mat=new T.MeshLambertMaterial({vertexColors:true})
 const strength=cfg.photoOnly?clamp((fit.seams??100)/100,0,1):0
 const join=cfg.photoOnly?clamp((fit.join??0)/100,0,1):0
 const steel='#576574',black='#151e29'
 function add(name,k,w,h,d,base,make){
  const key=k?name+k:name,raw=cfg[key]||{}
  const opt=cfg.photoOnly?photoPart(name,raw):raw
  if(!opt)return
  if(opt.series==='off')return
  const b=batch(),measured=dimensions(opt,w,h,d)
  const paint=opt.color||opt.shape?.color||base
  const front=opt.shape||opt.views?.[4],side=opt.views?.[2]||opt.views?.[6]
  function shell(top,len,profile,color=paint,z=0){
   b.loft(profile.map(([v,xr,zr,offset=0])=>[0,top-v*len,z+offset,
    w*xr*(.69+.35*section(front,v)),d*zr*(.69+.35*section(side,v))]),color)
  }
  const fitted=photoOptions(name,opt)
  const peer={upper:'lower',lower:'upper',thigh:'shin',shin:'thigh'}[name]
  const linked=peer?captured(cfg[peer+k]?.shape)&&cfg[peer+k].series!=='off':name==='cap'?captured(cfg.chest?.shape):captured(cfg.belt?.shape)&&captured(cfg.core?.shape)
  const layout=linked&&strength?{strength,span:fit.span||150,torso}:null
  const skin=photoMesh(name,k,{...fitted,detail:fit.detail,layout,join,multi:cfg.photoOnly&&fit.multi,rigid:cfg.photoOnly&&fit.rigid,preview:cfg.preview||fitted.preview,section:fit.sections?.[key],edges:fit.edges?.[name],volume:fit.volume,plan:fit.plan,turn:fit.turn,crest:fit.crest},w,h,d,!!(cfg.cap1?.shape?.pod||cfg["cap-1"]?.shape?.pod))
  if(!skin&&cfg.photoOnly)return
  if(!skin)make(b.block,b.loft,shell,paint,opt)
  const mesh=skin||b.finish(mat)
  if((fitted.form==='source'||curved(opt))&&skin){measured[0]=w;measured[2]=d}
  if(opt.registered?.length)measured[2]=d
  if(fit.plan&&name==="chest")measured[2]*=fit.plan.body
  if(fit.plan&&name==="cap"&&!curved(opt))measured[2]*=fit.plan[k].depth
  if(fit.plan&&name==="cap"&&!curved(opt))measured[0]*=fit.plan[k].span
  mesh.scale.set((opt.shape?.pod&&!curved(opt)?fit.plan?.[k]?.span||1:measured[0]/w)*(opt.w||100)/100,(opt.h||100)/100,measured[2]/d)
  if(cfg.photoOnly)matchWidth(name,opt,mesh,fit.fidelity)
  mesh.scale.z*=(opt.depth||100)/100
  if(name==='head')mesh.scale.multiplyScalar((fit.headSize||100)/100)
  if(name==='chest')mesh.scale.z*=(fit.projection||100)/100*((fitted.form||opt.shape?.style)==='keel'?1.18:1)
  mesh.userData={dx:opt.x||0,dy:opt.y||0,length:h,sy:mesh.scale.y}
  mesh.name=key;root.add(mesh);pieces[key]=mesh
 }
 if(!cfg.photoOnly&&curved(cfg.belt)&&cfg.belt.shape?.skin&&cfg.belt.series!=='off'){
  for(const k of [-1,1]){
   const m=photoMesh('skirt',k,{...cfg.belt,detail:fit.detail},120,120,90)
   m.name='skirt'+k;pieces[m.name]=m;root.add(m)
  }
 }
 const mounts=[],anchors={}
 for(const [key,gear] of Object.entries(cfg.gear||{})){
  if(cfg.photoOnly&&!captured(gear.shape))continue
  const joint=jointFor(key,gear,fit),{w,h,pivot:origin}=joint
  const mesh=photoMesh('gear',0,{shape:gear.shape,form:'free',detail:fit.detail},w,h,clamp(w*.36,26,85))
  if(!mesh)continue
  mesh.name='gear-'+key;root.add(mesh)
  mesh.geometry.translate((.5-origin[0])*w,origin[1]*h,0)
  mounts.push({mesh,gear,joint})
  // Invisible joint targets keep equipment attached when a plate is occluded.
  if(cfg.photoOnly){
   const id=joint.parent
   const target=new T.Group()
   target.userData={dx:0,dy:0,sy:1,length:145}
   anchors[id]=target
  }
 }
 const torso=fit.torso||890-(fit.leg||530)
 add('head',0,137,144,145,white,(box,loft,shell,c,opt)=>{
  const helmet=opt.color||(light(c)<90?white:c)
  shell(135,127,[[0,.44,.48],[.14,.83,.84],[.47,1,1],[.8,.89,.94],[1,.53,.66]],helmet,8)
  box(0,16,0,77,65,73,steel)
  box(0,71,74,97,37,28,black)
  loft([[0,66,90,62,18],[0,41,99,39,21],[0,18,86,22,16]],helmet)
  box(0,125,45,23,48,68,helmet)
  for(const s of [-1,1]){
   box(s*24,73,89,30,7,6,accent)
   box(s*56,59,28,28,68,73,helmet)
   box(s*66,73,1,17,42,39,steel)
   const tips=opt.shape?.paths?.flat().filter(([x,y])=>y<170&&x*s>500*s)
   const reach=tips?.length?104:69
   loft([[s*reach,194,104,4,5],[s*51,131,98,14,15],[s*9,88,96,19,16]],accent)
  }
  box(0,94,96,25,28,19,accent)
 })
 add('chest',0,245,torso*.56,175,dark,(box,loft,shell,c)=>{
  shell(12,torso*.58,[[0,.69,.66],[.15,1,.95],[.39,1.08,1],[.77,.85,.91],[1,.62,.71]])
  box(0,-28,0,2*(fit.span||150),50,79,black)
  for(const s of [-1,1]){
   box(s*68,-torso*.23,77,75,60,32,c)
   for(let j=0;j<3;j++)box(s*68,-torso*.23+(j-1)*12,94,50,6,6,accent)
  }
  loft([[0,-12,78,89,36],[0,-42,96,61,34],[0,-78,101,26,20]],accent)
 })
 add('core',0,152,torso*.43,127,dark,(box,loft,shell,c)=>{
  shell(0,torso*.43,[[0,.96,1],[.3,.81,.94],[.79,.86,.89],[1,1,1]])
  for(let i=1;i<=3;i++)box(0,-torso*.085*i,0,151,13,138,i===3?steel:c)
 })
 add('belt',0,237,torso*.42,155,white,(box,loft,shell,c)=>{
  shell(0,torso*.38,[[0,.68,.77],[.22,.87,1],[.85,1,.89],[1,.82,.71]],dark)
  for(const s of [-1,1])loft([[s*55,-8,56,90,46],[s*77,-37,75,97,56],[s*86,-torso*.36,89,103,44],[s*80,-torso*.4,89,68,28]],c)
  loft([[0,-7,83,80,43],[0,-40,105,65,40],[0,-torso*.45,110,33,26]],white)
  box(0,-24,112,55,32,16,accent)
 })
 add('pack',0,255,270,110,accent,(box,loft,shell,c)=>{
  box(0,-54,-115,158,162,85,dark)
  for(const s of [-1,1]){
   box(s*55,-126,-140,47,75,53,steel)
   loft([[s*159,259,-236,7,9],[s*141,208,-223,28,42],[s*79,27,-141,57,79],[s*57,-65,-133,43,62]],c)
   loft([[s*150,185,-234,9,12],[s*107,34,-177,29,78],[s*93,-39,-160,25,65]],white)
  }
 })
 for(const k of [-1,1]){
  const s=-k
  add('cap',k,153,135,152,white,(box,loft,shell,c)=>{
   shell(47,127,[[0,.63,.68],[.17,.91,.83],[.61,1.06,1],[.88,.83,.95],[1,.7,.79]],c)
   box(s*66,-28,0,25,54,104,c)
   box(s*74,-28,4,14,11,74,steel)
   box(0,-69,0,96,24,115,dark)
  })
  add('upper',k,82,145,92,dark,(box,loft,shell,c)=>{
   box(0,-77,0,63,176,67,black)
   shell(10,151,[[0,.76,.8],[.22,1,1],[.8,.94,.98],[1,.76,.85]],c)
   box(s*39,-74,0,15,83,55,steel)
   box(0,-144,0,87,55,81,dark)
  })
  add('lower',k,106,145,116,accent,(box,loft,shell,c)=>{
   box(0,-75,0,67,177,74,black)
   shell(10,158,[[0,.77,.74],[.22,1,1],[.71,.94,.97],[1,.66,.79]],c)
   box(0,-89,51,64,74,18,c)
   box(0,-58,61,60,11,6,dark)
   box(s*46,-70,2,22,106,76,white)
   box(s*54,-79,4,16,62,41,c)
   box(0,-143,0,79,22,92,steel)
  })
  add('fist',k,74,88,78,black,(box,loft,shell,c)=>{
   box(0,-36,0,72,87,77,c)
   box(s*29,-28,0,27,65,84,white)
   for(let j=0;j<3;j++)box(-s*12,-24-19*j,36,55,17,27,dark)
  })
  add('thigh',k,104,254,117,white,(box,loft,shell,c)=>{
   box(0,-128,0,78,274,80,dark)
   shell(0,239,[[0,.85,.91],[.23,1,1],[.86,.85,.88],[1,.74,.8]],c)
   box(0,-124,53,74,165,26,white)
   box(0,-244,0,97,71,100,steel)
  })
  add('shin',k,138,290,166,white,(box,loft,shell,c)=>{
   shell(19,300,[[0,.59,.71],[.2,.95,1],[.36,1,.94],[.63,.74,.76],[.92,.59,.66],[1,.68,.73]],c)
   loft([[0,41,45,44,46],[0,-32,77,78,61],[0,-127,72,52,43],[0,-174,60,32,28]],white)
   loft([[0,-126,58,53,39],[0,-212,57,36,28],[0,-270,55,51,39]],accent)
   box(0,-273,5,124,48,157,white)
   box(0,-290,0,84,52,92,steel)
  })
  add('foot',k,119,91,210,dark,(box,loft,shell,c)=>{
   box(0,-66,36,122,35,216,black)
   loft([[0,3,5,84,121],[0,-28,24,112,180],[0,-54,43,118,207]],c)
   box(0,-31,78,67,32,108,accent)
   box(0,-7,16,118,28,142,white)
  })
  add('blade',k,36,468,49,steel,(box,loft,shell,c)=>{
   box(0,54,0,24,136,26,dark)
   box(0,0,0,95,28,41,white)
   loft([[0,0,0,35,42],[0,-385,0,30,40],[0,-456,19,4,6]],c)
   loft([[0,-10,22,12,10],[0,-380,20,10,8],[0,-456,19,3,5]],white)
  })
 }
 // Untextured hinge inserts are mechanical joints, never replacement armour.
 const sockets={}
 if(join&&pieces.chest){
  fitUpper(pieces,fit,cfg)
  for(const k of [-1,1]){
   if(!pieces['cap'+k]||!pieces['upper'+k])continue
   const b=batch()
   b.block(0,0,0,1,44,53,'#26313b',.21)
   b.block(.39,0,0,.22,55,65,'#394854',.18)
   const joint=b.finish(mat)
   joint.name='socket'+k;root.add(joint);sockets[k]=joint
  }
 }
 const jointAxis=new T.Vector3(1,0,0),pivot=new T.Vector3()
 const hinges={}
 if(strength)for(const k of [-1,1])for(const [id,a,b,r] of [['elbow','upper','lower',32],['knee','thigh','shin',41]]){
  if(!pieces[a+k]||!pieces[b+k])continue
  const batchJoint=batch()
  if(fit.rigid)bearing(pieces[a+k],pieces[b+k],r,batchJoint.tri)
  else{
   const width=r*Math.min(1.12,pieces[a+k].scale.x,pieces[b+k].scale.x)
   batchJoint.block(0,0,0,width*1.72,r*1.84,width*1.62,'#28313f',.24)
   batchJoint.block(0,0,0,width*1.84,r*.45,width*1.69,'#424e60')
  }
  const joint=batchJoint.finish(mat)
  joint.name=id+k;hinges[joint.name]=joint;root.add(joint)
 }
 const poseChains=buildChains(cfg.links,root,pieces,anchors,fit.detail)
 const down=new T.Vector3(0,-1,0),dir=new T.Vector3()
 function update({arms,legs,state,center,lean,mirror,torso,near,slash}){
  const {bearing,t,fall,debris,dash,hit,aim,recoil}=state
  root.rotation.set(0,bearing,fall*1.48,'YXZ')
  root.position.set(-fall*510,fall*140,0)
  function place(key,x,y,z,rot=0){
   const o=pieces[key]||anchors[key];if(!o)return
   o.position.set(x+o.userData.dx,y-o.userData.dy,z)
   o.rotation.set(rot,0,0)
   return o
  }
  function segment(key,a,b){
   const o=place(key,...a);if(!o)return
   dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
   o.scale.y=o.userData.sy*dir.length()/o.userData.length
   dir.normalize()
   if(fit.rigid)o.rotation.set(-Math.atan2(dir.z,-dir.y),0,Math.asin(clamp(dir.x,-1,1)),'XYZ')
   else o.quaternion.setFromUnitVectors(down,dir)
  }
  function body(n,dist,forward=0){
   place(n,0,-center+dist*Math.cos(lean)-forward*Math.sin(lean)-4*Math.sin(t*2.7),dist*Math.sin(lean)+forward*Math.cos(lean),lean)
  }
  body('chest',torso);body('core',torso*.57);body('belt',torso*.285)
  body('head',torso+(cfg.head?.shape?.skin?10:18),29);body('pack',torso-7)
  if(pieces.head)pieces.head.rotation.x=lean*.45+hit*.28
  for(const a of arms){
   const k=-a.k*mirror,top=a.shoulder.xyz,mid=a.elbow.xyz,end=a.wrist.xyz
   segment('upper'+k,top,mid);segment('lower'+k,mid,end)
   const elbow=hinges['elbow'+k]
   if(elbow){elbow.position.set(...mid);elbow.quaternion.copy(pieces['upper'+k].quaternion).slerp(pieces['lower'+k].quaternion,.5)}
   const wide=curved(cfg['cap'+k])
   const lift=clamp((Math.abs(Math.atan2(mid[2]-top[2],top[1]-mid[1]))-.22)/1.17,0,1)
   const clearance=lift*(fit.clearance??100)/100
   const cap=place('cap'+k,top[0]-k*clearance*9,top[1]+clearance*(wide?28:38),top[2]-clearance*19,-.14*lift)
   if(cap)cap.rotation.z=-k*(clearance*(wide?.145:.21)+dash*.09)
   const joint=sockets[k]
   if(joint){
    const chest=pieces.chest
    cap.rotation.x+=lean*.58*join
    cap.position.z+=join*(chest.position.z-55*Math.sin(lean)-top[2])*.45
    pivot.set(-k*Math.min(48,(fit.span||150)*.35),-55,-8)
    pivot.applyQuaternion(chest.quaternion).add(chest.position)
    dir.set(...top).sub(pivot)
    joint.position.copy(pivot).addScaledVector(dir,.5)
    joint.scale.set(dir.length()+8,join,join)
    joint.quaternion.setFromUnitVectors(jointAxis,dir.normalize())
   }
   const fist=place('fist'+k,...end,-a.b)
   if(fit.rigid&&fist&&pieces['lower'+k])fist.quaternion.copy(pieces['lower'+k].quaternion)
   const cut=state.slash&&a.k===near?Math.min(1,state.slash*5,(1-state.slash)*5):0
   const sword=place('blade'+k,-k*137*(1-cut)+(end[0]-k*26)*cut,
    (-center+42)*(1-cut)+(end[1]-32)*cut,-62*(1-cut)+end[2]*cut,.95*(1-cut)-(1.65+1.33*slash)*cut)
   if(sword)sword.rotation.z=-k*cut*.52
  }
  for(const leg of legs){
   const k=-leg.k*mirror
   const skirt=pieces['skirt'+k]
   if(skirt){
    skirt.position.copy(pieces.belt.position)
    skirt.rotation.set(lean-.3*Math.max(0,(leg.knee.xyz[2]-leg.hip.xyz[2])/210),0,-k*(.08+Math.min(.6,Math.abs(leg.knee.xyz[2]-leg.hip.xyz[2])*.002)))
   }
   segment('thigh'+k,leg.hip.xyz,leg.knee.xyz)
   segment('shin'+k,leg.knee.xyz,leg.ankle.xyz)
   const knee=hinges['knee'+k]
   if(knee){knee.position.set(...leg.knee.xyz);knee.quaternion.copy(pieces['thigh'+k].quaternion).slerp(pieces['shin'+k].quaternion,.5)}
   const shoe=place('foot'+k,...leg.ankle.xyz,leg.pitch+dash*.7)
   if(shoe)shoe.rotation.y=-k*.13
  }
  for(const {mesh,gear,joint} of mounts){
   const {parent:id,x,y,z,spread}=joint
   const parent=pieces[id]||anchors[id]
   mesh.visible=!!parent
   if(!parent)continue
   mesh.position.set(x,y,z).applyQuaternion(parent.quaternion).add(parent.position)
   mesh.quaternion.copy(parent.quaternion)
   mesh.rotateZ(((gear.angle||0)+spread*clamp(dash||0,0,1))*Math.PI/180)
  }
  poseChains(state)
  if(debris)root.children.forEach((o,i)=>{
   o.position.x+=Math.sin(i*41)*debris*380
   o.position.y=Math.max(30,o.position.y+debris*390-980*debris**2)
   o.position.z+=Math.cos(i*15)*debris*240
   o.rotateZ(debris*(i%7-3)*2)
  })
 }
 function dispose(){root.children.forEach(o=>{o.geometry.dispose();if(o.material.map){o.material.map.dispose();o.material.dispose()}});mat.dispose()}
 return {root,pieces,update,dispose,reviseLinks:poseChains.revise}
}
