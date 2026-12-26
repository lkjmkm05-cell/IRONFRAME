import {chooseViews,enableBlend,registerPaint,projectCamera} from './photo-blend.js'
// Local coordinates: +Z faces the front camera. For bearing theta the
// horizontal screen coordinate is X cos(theta) + Z sin(theta).
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const N=24
const mix=(a,b,t)=>a+(b-a)*t
export function fuseDepth(v,start,views,gain){
 if(!gain||start>=v.length||!views.some(a=>a.i!==4))return
 let top=-Infinity,bottom=Infinity,left=Infinity,right=-Infinity,near=-Infinity,far=Infinity
 for(let j=start;j<v.length;j+=3){
  top=Math.max(top,v[j+1]);bottom=Math.min(bottom,v[j+1])
  left=Math.min(left,v[j]);right=Math.max(right,v[j])
  near=Math.max(near,v[j+2]);far=Math.min(far,v[j+2])
 }
 const h=top-bottom,w=right-left,d=near-far,cx=(right+left)/2,cz=(near+far)/2
 if(Math.min(w,h,d)<.01)return
 // Intersect the source triangles with horizontal planes. Sampling vertices
 // alone misses the middle of large uninterrupted armour panels.
 const cuts=Array.from({length:N+1},()=>({lo:Infinity,hi:-Infinity,limits:[]}))
 for(let j=start;j<v.length;j+=9)for(let e=0;e<3;e++){
  const a=j+3*e,b=j+3*((e+1)%3)
  const y=(top-v[a+1])*N/h,z=(top-v[b+1])*N/h
  if(Math.abs(z-y)<1e-7)continue
  const last=Math.min(N,Math.floor(Math.max(y,z)+1e-6))
  for(let n=Math.max(0,Math.ceil(Math.min(y,z)-1e-6));n<=last;n++){
   const t=clamp((n-y)/(z-y),0,1),depth=mix(v[a+2],v[b+2],t)
   cuts[n].lo=Math.min(cuts[n].lo,depth);cuts[n].hi=Math.max(cuts[n].hi,depth)
  }
 }
 for(const [n,row] of cuts.entries()){
  let weight=0,sum=0,center=0
  row.shift=0;row.scale=1
  const span=row.hi-row.lo
  if(span<d*.08)continue
  for(const view of views){
   const s=view.samples[n]
   if(!s||view.i===4)continue
   const size=view.aspect*h
   if(view.i%2){
    // Registration already reflects the left cameras. Opposite diagonals
    // constrain different corners, even if their total widths are identical.
    const sign=view.i===1||view.i===5?1:-1
    const pad=d*.065
    row.limits.push({sign,lo:Math.SQRT2*s[0]*size-pad,hi:Math.SQRT2*s[1]*size+pad})
   }else{
    const depth=(s[1]-s[0])*size
    if(depth<d*.09||depth>d*2.5)continue
    sum+=depth;center+=(s[0]+s[1])*.5*size;weight++
   }
  }
  if(weight){
   const mid=(row.lo+row.hi)*.5
   const trust=weight===2?.9:.76
   row.scale=1+trust*(clamp(sum/weight/span,.58,1.6)-1)
   row.shift=trust*clamp(cz+center/weight-mid,-.23*d,.23*d)
  }
 }
 function project(row,x,z){
  if(row.hi<=row.lo)return z
  const mid=(row.lo+row.hi)*.5
  let next=mid+(z-mid)*row.scale+row.shift
  let lo=-Infinity,hi=Infinity
  for(const view of row.limits){
   lo=Math.max(lo,cz+view.lo-view.sign*x)
   hi=Math.min(hi,cz+view.hi-view.sign*x)
  }
  // Keep a minimum web, even when opposing photos disagree or a wing
  // obscures the measured plate. Never move the front outline in X/Y.
  if(hi-lo>d*.05){
   const clipped=clamp(next,lo,hi)
   next+=.78*clamp(clipped-next,-.22*d,.22*d)
  }
  return next
 }
 for(let j=start;j<v.length;j+=3){
  const t=clamp((top-v[j+1])*N/h,0,N),i=Math.min(N-1,Math.floor(t))
  const z=v[j+2],x=v[j]-cx
  v[j+2]=mix(z,mix(project(cuts[i],x,z),project(cuts[i+1],x,z),t-i),gain)
 }
}

// Reproject only side and diagonal surfaces. Keep front/rear artwork and
// internal hardware untouched. One affine projection per view avoids seams.
export function paintViews(v,start,coords,groups,skins,uv){
 const cameras=new Map()
 for(const i of new Set(groups)){
  if(!i||i===4||!skins[i])continue
  const c=Math.cos(i*Math.PI/4),s=Math.sin(i*Math.PI/4)
  let lo=Infinity,hi=-Infinity,top=-Infinity,bottom=Infinity
  for(let j=start;j<v.length;j+=3){
   const x=v[j]*c+v[j+2]*s
   lo=Math.min(lo,x);hi=Math.max(hi,x)
   top=Math.max(top,v[j+1]);bottom=Math.min(bottom,v[j+1])
  }
  if(hi-lo>.001&&top-bottom>.001)cameras.set(i,{lo,hi,top,bottom,c,s})
 }
 for(let j=start;j<v.length;j+=9){
  const i=groups[j/9],cam=cameras.get(i)
  if(!cam)continue
  const {lo,hi,top,bottom,c,s}=cam
  for(let a=j;a<j+9;a+=3){
   const x=(v[a]*c+v[a+2]*s-lo)/(hi-lo)
   const pair=uv(i,skins[i].flip?1-x:x,(top-v[a+1])/(top-bottom))
   coords[a/3*2]=pair[0];coords[a/3*2+1]=pair[1]
  }
 }
}

// Project the selected photograph onto the actual moving shell. A single
// view across all visible triangles avoids a patchwork of neighbouring UVs.
// Cache only camera constants, rather than eight copies of a mesh or atlas.
export function bindProjection(mesh,skins,uv,k){
 const geo=mesh.geometry,{position:p,uv:tex}=geo.attributes
 const start=geo.userData.shellStart,base=tex.clone()
 const next=tex.clone(),cameras=[],pair={}
 geo.setAttribute('alternateUv',next)
 geo.setAttribute('fallbackUv',base)
 enableBlend(mesh)
 let last,other,ready=false
 function initialize(){
  for(let i=0;i<8;i++){
   if(!skins[i])continue
   // The final part scale is applied by forge after mesh construction.
   const c=Math.cos(i*Math.PI/4)*mesh.scale.x,s=Math.sin(i*Math.PI/4)*mesh.scale.z
   let l=Infinity,r=-Infinity,top=-Infinity,bottom=Infinity
   for(let j=start;j<p.count;j++){
    const x=p.getX(j)*c+p.getZ(j)*s
    l=Math.min(l,x);r=Math.max(r,x)
    top=Math.max(top,p.getY(j));bottom=Math.min(bottom,p.getY(j))
   }
   if(r-l<.001||top-bottom<.001)continue
   const flip=i?!!skins[i].flip:!!skins[i].flip!==(k===1)
   const [u,v]=uv(i,flip?1:0,0),[end,b]=uv(i,flip?0:1,1)
   const cam={i,c,s,l,r,top,bottom,u,v,du:end-u,dv:b-v,flip}
   registerPaint(p,start,skins[i],cam)
   cameras.push(cam)
  }
 }
 function apply(attr,cam){
  if(cam)projectCamera(attr,p,start,cam)
  else{attr.array.set(base.array);attr.needsUpdate=true}
 }
 mesh.projectSkin=()=>{
  if(!ready){initialize();ready=true}
  const e=mesh.matrixWorld.elements
  const x=-e[2]/mesh.scale.x,z=e[10]/mesh.scale.z,len=Math.hypot(x,z)
  chooseViews(cameras,Math.atan2(x,z),pair)
  const fade=clamp((.45-len)/.22,0,1)
  mesh.viewFallback.value=fade*fade*(3-2*fade)
  if(fade===1){pair.a=null;pair.mix=0}
  if(last!==pair.a){apply(tex,pair.a);last=pair.a}
  if(pair.mix&&other!==pair.b){apply(next,pair.b);other=pair.b}
  mesh.viewBlend.value=pair.mix
 }
}
