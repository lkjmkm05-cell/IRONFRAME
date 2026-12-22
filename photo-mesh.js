import {finish} from './finish.js'
import {fuseDepth,paintViews,bindProjection} from './view-fit.js'
import {alignPlate} from './limb-fit.js'
import {fitShell} from './clearance.js'
import {fitSections} from './registration.js'
import {splitRows} from './silhouette.js'
import {wing} from './wing.js'
import {armorGeometry} from './armored.js'
import {faceMode,fittedFace,monoHelmet} from './face-fit.js'
import {collar,headPaint} from './swept-head.js'
import {thickness,atSection} from './articulation.js'
import {fitVolume} from './upper-volume.js'
import {sculpt} from './adaptive.js'
import {curved,curvedMesh} from './curved.js'
import {helmet,breastplate} from './torso.js'
import {hull} from './hull.js'
import * as T from './t.js'
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
// Pack the independently masked views of a socket into one small, immutable atlas.
function atlas(skins,tint,detail){
 const entries=[...new Set(skins.filter(Boolean))]
 const W=Math.max(...entries.map(s=>s.W)),H=entries.reduce((h,s)=>h+s.H,0)
 const bytes=new Uint8Array(W*(H+1)*4),offset=new Map()
 let y=0
 for(const s of entries){
  offset.set(s,y)
  for(let j=0;j<s.H;j++)bytes.set(s.rgba.subarray(j*s.W*4,(j+1)*s.W*4),4*W*(y+j))
  finish(s,bytes,W,y,detail)
  y+=s.H
 }
 if(tint){
  const color=[1,3,5].map(i=>parseInt(tint.slice(i,i+2),16))
  for(let i=0;i<4*W*H;i+=4){
   const value=(bytes[i]+bytes[i+1]+bytes[i+2])/600
   for(let k=0;k<3;k++)bytes[i+k]=Math.min(255,color[k]*(.3+.8*value))
  }
 }
 bytes.set([39,49,66,255],W*H*4)
 const map=new T.DataTexture(bytes,W,H+1)
 map.colorSpace=T.SRGBColorSpace;map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true
 function uv(i,u,v){
  const s=skins[i]||skins[0]
  return [(.5+clamp(u,0,1)*(s.W-1))/W,(offset.get(s)+.5+clamp(v,0,1)*(s.H-1))/(H+1)]
 }
 return {map,uv}
}
export function photoMesh(name,k,opt,w,h,d,covered=false){
 const shape=opt.shape,front=shape?.skin
 if(!front)return
 const views=opt.views||{},skins=[front,...Array.from({length:7},(_,i)=>views[i+1]?.skin)]
 // A side crop containing both the hand and waist cannot register as a forearm.
 if(!opt.registered&&['lower','upper','thigh','shin'].includes(name)){
  for(let i=1;i<8;i++)if(skins[i]&&skins[i].W/skins[i].H>1.85)skins[i]=null
 }
 const style=faceMode(opt)
 const source=style==='source'&&shape.paths?.[0]?.length>=3
 const detailed=(source||style==='free')&&shape.paths?.length&&splitRows(shape.paths)
 const swept=!source&&curved(opt)&&name==='head'
 const face=!source&&name==='head'&&!swept&&fittedFace(opt,{...opt.volume,shellColor:opt.color})
 if(face)skins[0]=face
 if(swept)skins[9]=headPaint(front,opt.volume,opt.color)
 if(!source&&name==='chest'&&shape.curved)skins[0]=collar(front)
 const top=!source&&!face&&!swept&&opt.plan?.roof&&!front.template&&['head','cap','chest'].includes(name)
 if(top)skins[8]=opt.plan.roof
 // A colour-filtered top image may contain only the surrounding backpack.
 // Do not paint a dark or saturated patch across a light helmet.
 let brightHelmet=false
 if(top&&name==='head'){
  let hits=0
  for(let i=0;i<front.rgba.length;i+=16)if(Math.min(front.rgba[i],front.rgba[i+1],front.rgba[i+2])>155)hits++
  brightHelmet=hits>front.rgba.length*.012
 }
 const {map,uv}=atlas(skins,swept||face?null:opt.color,opt.detail),verts=[],coords=[],colors=[]
 const sign=k===1?-1:1
 const frontUV=u=>front.flip!==(k===1)?1-u:u
 const groups=opt.multi&&opt.registered?.length?[]:null
 const point=(v,i,u,t)=>{
  const p=[v,uv(i,u,t)]
  if(groups)p.view=i
  return p
 }
 function tri(a,b,c,light=1){
  let roof=false
  if(top&&Math.min(a[0][1],b[0][1],c[0][1])>(name==='head'?h*.72:name==='cap'?15:0)){
   const [x,y,z]=a[0],u=b[0],v=c[0]
   const ny=(u[2]-z)*(v[0]-x)-(u[0]-x)*(v[2]-z)
   const nx=(u[1]-y)*(v[2]-z)-(u[2]-z)*(v[1]-y)
   const nz=(u[0]-x)*(v[1]-y)-(u[1]-y)*(v[0]-x)
   roof=Math.abs(ny)>1.65*Math.hypot(nx,nz)
  }
  if(groups)groups.push(a.view||0)
  const points=[a,b,c]
  let topUV
  if(roof){
   const cap=name==='cap',s=skins[8]
   topUV=points.map(([p])=>{
    const x=(cap?.5-.3*k:.5)+clamp(p[0]/w,-.55,.55)*(cap?.32:name==='head'?.115:.21)
    const v=.5+p[2]/d*(cap?.3:.45)
    const j=4*(Math.round(clamp(v,0,1)*(s.H-1))*s.W+Math.round(clamp(x,0,1)*(s.W-1)))
    if(brightHelmet&&Math.min(s.rgba[j],s.rgba[j+1],s.rgba[j+2])<=108)roof=false
    return uv(8,x,v)
   })
  }
  for(let i=0;i<3;i++){
   const [p,base]=points[i],q=roof?topUV[i]:base
   verts.push(...p);coords.push(...q);const shade=light*(points[i][2]??1);colors.push(shade,shade,shade)
  }
 }
 function quad(a,b,c,e,l){tri(a,b,c,l);tri(a,c,e,l)}
 // Recess the mechanical linkage beneath the photographic shell.
 function link(x,y,z,width,height,depth){
  if(detailed&&!(opt.rigid&&['upper','lower','thigh','shin','fist','foot'].includes(name)))return
  const corners=Array.from({length:8},(_,i)=>[[x+(i&1?.5:-.5)*width,y+(i&2?.5:-.5)*height,z+(i&4?.5:-.5)*depth],[.5/map.image.width,1-.5/map.image.height]])
  for(const [a,b,c,e] of [[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]])quad(corners[a],corners[b],corners[c],corners[e],.88)
 }
 if(['upper','lower','thigh','shin'].includes(name)){
  if(opt.rigid&&detailed){
   const reach=opt.layout?.strength||0
   const inset=.06+.062*reach
   const proximal=name==='upper'||name==='thigh'
   link(0,(proximal?-.06:-.94)*h,0,w*.32,h*.19,d*.24)
   link(0,(proximal?inset-1:-inset)*h,0,w*(.32+.035*reach),h*(.19+.124*reach),d*(.24+.06*reach))
  }else link(0,-h/2,0,w*.48,h+36,d*.42)
 }
 if(opt.rigid&&name==='fist')link(0,-4,0,34,45,34)
 if(opt.rigid&&name==='foot')link(0,-7,0,46,61,50)
 if(name==='chest'&&!opt.preview&&opt.join!==1)link(0,-42,-10,371*(1-(opt.join||0)),40,52)
 if(name==='head')link(0,swept?-35:1,-13,59,swept?50:74,60)
 if(name==='core')link(0,-h*.42,0,104,h*1.33,93)
 const shellStart=verts.length
 const pod=shape.pod
 const api={point,tri,quad}
 if(source){
  const [width,height]=shape.sourceSize||[w,h]
  if(!wing(0,opt,width,height,d,skins,api,name))sculpt(name,k,opt,w,h,d,skins,api,'free')
 }
 else if(front.template?.armored&&(style==='long'||name==='chest'))armorGeometry(style,name,front.template,h,api,opt.volume)
 else if(face&&style==='round')monoHelmet(api,{pipes:!!front.template?.mono,...opt.volume})
 else if(style==='free'&&['cap','gear'].includes(name)&&shape.paths?.[0]?.length>=3){
  if(!wing(k,opt,w,h,d,skins,api))sculpt(name,k,opt,w,h,d,skins,api,style)
 }
 else if(style==='free'&&(detailed||name==='pack'||name==='blade')&&shape.paths?.length){
  const mount=name==='pack'&&shape.mount
  if(mount){w=mount[2]*964;h=mount[3]*964}
  const origin=mount?mount[1]*964+h/2:name==='foot'?18:0
  const contour=opt.rigid&&['upper','lower','thigh','shin','foot','fist','belt','core'].includes(name)
  if(!wing(k,opt,w,h,d,skins,api,null,origin,contour))sculpt(name,k,opt,w,h,d,skins,api,style)
 }
 else if(style==='free'||style==='round')sculpt(name,k,opt,w,h,d,skins,api,style)
 else if(curved(opt)&&name!=='blade')curvedMesh(name,k,opt,w,h,d,skins,api)
 else if(name==='head')helmet(shape,skins,covered,api)
 else if(name==='chest'){
  breastplate(w,h,d,skins,api)
  if(style==='orb'){
   const lens=(i,r,z)=>{
    const a=i*Math.PI/12,x=r*Math.cos(a),y=r*Math.sin(a)
    return point([w*x,h*(-.31+y),d*z],0,.5+x,.35-y)
   }
   const rings=[[.22,.64],[.2,1.015],[.16,1.06],[.146,1.018],[.115,1.092],[.055,1.123],[0,1.13]]
   for(let i=0;i<24;i++)for(let j=1;j<rings.length;j++){
    const v=(a,b)=>lens(a,...rings[b])
    quad(v(i,j-1),v(i+1,j-1),v(i+1,j),v(i,j),[0,.62,1.22,.57,.9,1,1.24][j])
   }
  }
 }
 else if(['cap','blade','pack'].includes(name)){
  const cap=name==='cap',pack=name==='pack'
  if(pod){w=clamp(pod[0]*910,185,425);h=clamp(pod[1]*890,158,375);d=108}
  if(pack){d=58;h=340;w=340}
  const x0=pod?sign*(w*.5-110):0,y0=pod?h-96:cap?49:pack?237:30,z0=pack?-142:pod?-26:0
  if(pod){
   // The joint and the cylindrical drive sit below the swept outer fin.
   link(0,0,-23,72,72,65)
   const side=skins[k===1?2:6]?k===1?2:6:0
   const cx=sign*(w*.49-110),cy=y0-h*.51
   const rings=[[0,36],[33,45],[71,38],[83,31],[81,23],[72,16]]
   function drive(j,f){
    const [offset,r]=rings[j],a=f*Math.PI/7
    const z=Math.cos(a)*r,y=Math.sin(a)*r
    return point([cx+offset*sign,cy+y,-51+z],side,side?.5+z*.007*sign:.49+sign*.09,side?.5-y*.007:.5-y*.001)
   }
   for(let f=0;f<14;f++){
    for(let j=0;j<rings.length-1;j++)
     quad(drive(j,f),drive(j,f+1),drive(j+1,f+1),drive(j+1,f),j<3?.9:.48)
    tri(drive(5,f),drive(5,f+1),point([cx+72*sign,cy,-51],side,.5,.5),.36)
   }
  }
  const guardVolume=pod?hull(skins):null
  const depthRows=cap?thickness(skins):null
  const widths=new Map()
  // Pick a stable paint swatch for the exposed wing rim. Sampling the
  // background-filled boundary produced a different colour on each triangle.
  const rim=pod?uv(0,frontUV(k===1?.79:.21),.48):null
  const flat=shape.paths[0].map(([x,y])=>[k===1?1-x/1000:x/1000,y/1000])
  {
   const loop=flat.map(([x,y])=>new T.Vector2(x,y))
   const faces=T.ShapeUtils.triangulateShape(loop,[])
   const [offset,depth]=[z0,d]
   const center=loop.reduce((a,p)=>a.add(p),new T.Vector2()).multiplyScalar(1/loop.length)
   function vertex(j,z,scale){
    const {x:u,y:v}=loop[j],rear=z<0
    const side=rear&&skins[4]?4:0
    let bend=0
    let thickness=depth
    if(pod){
     // One continuous shell: no walls at the internal fin/guard boundary.
     const outer=k===1?1-u:u
     const guard=clamp((.62-outer)/.32,0,1)
     const wing=clamp((.56-v)*5,0,1)
     bend=guard*28-wing*13
     thickness=46+guard*52+(1-guard)*(1-wing)*9
     if(!widths.has(v))widths.set(v,guardVolume.ring(v))
     const cut=widths.get(v)
     const back=cut[8][1],front=cut[0][1]
     thickness*=clamp(front-back,.6,1)*clamp(1.2-Math.abs(v-.58)*1.9,.68,1)
    }
    if(pack&&opt.plan?.finReach)bend-=opt.plan.finReach*Math.max(0,1-v*1.45)
    if(cap){
     const along=clamp((sign*(x0+(u-.5)*w)+45)/w,0,1)
     thickness*=1+.4*(atSection(depthRows,v)-1)+.36*(atSection(opt.plan?.sections?.[k],along)-1)
    }
    if(cap&&opt.plan?.[k]){
     const along=clamp((sign*(x0+(u-.5)*w)+45)/w,0,1)
     bend+=opt.plan[k].sweep*along+(opt.plan[k].bow||0)*Math.sin(Math.PI*along)
    }
    return point([x0+(u-.5+(center.x-u)*(1-scale))*w,y0-(v+(center.y-v)*(1-scale))*h,offset+z*thickness+bend],side,side?1-u:frontUV(u),v)
   }
   const rings=[[.5,.971],[.30,1],[-.30,1],[-.5,.971]].map(([z,s])=>loop.map((_,j)=>vertex(j,z,s)))
   for(const [a,b,c] of faces){
    tri(rings[0][a],rings[0][c],rings[0][b])
    tri(rings[3][a],rings[3][b],rings[3][c],skins[4]?1:.57)
   }
   for(let j=0;j<loop.length;j++){
    const n=(j+1)%loop.length
    for(let r=0;r<3;r++){
     const a=rings[r],b=rings[r+1]
     if(r===1){
      const idx=loop[j].x>.5?6:2
      const side=cap&&!pod&&skins[idx]?idx:0
      const ridge=loop[j].clone().lerp(loop[n],.5).lerp(center,.055)
      const trim=rim||uv(0,frontUV(ridge.x),ridge.y)
      const edge=(p,u)=>pod?[p[0],trim]:side?point(p[0],side,.5+p[0][2]/d*(idx===2?1:-1),(y0-p[0][1])/h):[p[0],u[1]]
      const shade=pod?.54+.27*(1-ridge.y):.62+.18*Math.abs(loop[j].x-loop[n].x)
      quad(edge(a[j],a[j]),edge(b[j],a[j]),edge(b[n],a[n]),edge(a[n],a[n]),shade)
     }else quad(a[j],b[j],b[n],a[n],.86)
    }
   }
  }
 }else{
  const foot=name==='foot',limb=['upper','lower','shin','thigh'].includes(name)
  const top=foot?8:name==='belt'?12:name==='fist'?11:14
  const length=h+(foot?0:24),count=limb?12:9
  const volume=hull(skins,limb),depthRows=limb?thickness(skins):null
  const rows=Array.from({length:count+1},(_,j)=>{
   const t=j/count,mid=foot?17+t*32:0
   const bevel=(j===0||j===count)?.88:1
   return volume.ring(t).map(([x,z])=>({x,z,p:[x*w*bevel,top-length*t,mid+z*d*bevel*(1+.24*(atSection(depthRows,t)-1))]}))
  })
  for(let f=0;f<16;f++){
   const n=(f+1)%16,cam=volume.camera(f<=2||f>=14?0:f>=6&&f<=10?8:f)
   const i=cam?.i||0
   function sample(j,k){
    const {x,z,p}=rows[j][k],t=j/count
    let u=cam?cam.project(x,z,t):.5+x
    if(!skins[4]&&f>=6&&f<=10)u=cam?cam.project(-x,z,t):.5-x
    if(!i)u=frontUV(u)
    return point(p,i,u,t)
   }
   const light=.86+.14*Math.cos(f*Math.PI/4)
   for(let j=0;j<count;j++)quad(sample(j,f),sample(j+1,f),sample(j+1,n),sample(j,n),light)
  }
  for(const j of [0,count])for(let f=1;f<15;f++){
   const p=n=>point(rows[j][n].p,0,.5,j/count)
   tri(p(0),p(f),p(f+1),.61)
  }
 }
 if(name==='pack'&&style==='free'){
  for(let i=shellStart;i<verts.length;i+=3){
   verts[i]+=(shape.mount?.[0]||0)*964
   verts[i+2]-=120
  }
 }
 if(face&&opt.volume?.maskWidth)for(let i=shellStart;i<verts.length;i+=3)verts[i]*=opt.volume.maskWidth/100
 if(name==='head'||name==='chest'){
  const inputs=opt.sourceSkin||face?[opt.sourceSkin||front,...skins.slice(1)]:skins
  if(opt.registered?.some(o=>o.i!==4))fitVolume(verts,shellStart,name,h,d,[front],{...opt,edges:null})
  else fitVolume(verts,shellStart,name,h,d,inputs,opt)
 }
 if(opt.registered?.length)fitSections(verts,shellStart,opt.registered,(opt.volume?.match??100)/100)
 if(opt.rigid&&['upper','lower','thigh','shin'].includes(name))alignPlate(verts,shellStart,h,shape,k,w)
 fitShell(verts,shellStart,name,k,h,opt,opt.layout)
 if(groups){
  fuseDepth(verts,shellStart,opt.registered,clamp((opt.volume?.match??100)/100,0,1))
  paintViews(verts,shellStart,coords,groups,skins,uv)
 }
 const geo=new T.BufferGeometry()
 geo.userData.shellStart=shellStart/3
 for(const [key,data,n] of [['position',verts,3],['uv',coords,2],['color',colors,3]])geo.setAttribute(key,new T.Float32BufferAttribute(data,n))
 geo.computeVertexNormals()
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide}))
 if(groups)bindProjection(mesh,skins,uv,k)
 return mesh
}
