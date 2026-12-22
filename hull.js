// Orthographic silhouette intersection. Fit one affine registration per
// camera, so a printed straight line stays straight over a whole panel.
const limit=(v,a,b)=>Math.max(a,Math.min(b,v))
const median=a=>a.sort((x,y)=>x-y)[a.length>>1]
const cameras=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)])
function register(s,i,limb){
 const samples=[]
 s.rows.forEach((r,j)=>{
  if(r&&r[1]-r[0]>.14)samples.push([j/Math.max(1,s.H-1)-.5,(r[0]+r[1])*.5,r[1]-r[0]])
 })
 if(samples.length<3)return
 const mean=f=>samples.reduce((a,b)=>a+f(b),0)/samples.length
 const x=mean(r=>r[0]),y=mean(r=>r[1])
 const shear=limb?limit(mean(([u,v])=>(u-x)*(v-y))/(mean(([u])=>(u-x)**2)||1),-.66,.66):0
 const scale=limb?limit(median(samples.map(r=>r[2]))*1.09,.45,1):1
 const center=t=>limb?y+shear*(t-.5-x):.5
 const [c,b]=cameras[i]
 function interval(t){
  const a=[],z=[]
  for(let j=-2;j<=2;j++){
   const r=s.rows[Math.round(limit(t+j*.025,.045,.955)*(s.H-1))]
   if(r){a.push(r[0]);z.push(r[1])}
  }
  if(!a.length)return [-.5,.5]
  const m=center(t),lo=(median(a)-m)/scale,hi=(median(z)-m)/scale
  return [limit(lo,-.55,-.24),limit(hi,.24,.55)]
 }
 return {i,c,b,interval,project:(x,z,t)=>center(t)+scale*(x*c+z*b)}
}
export function hull(skins,limb=false){
 const views=[],seen=new Set()
 for(const i of [0,4,2,6,1,7,3,5]){
  const s=skins[i]
  if(!s||seen.has(s.rgba))continue
  const v=register(s,i,limb)
  if(!v)continue
  seen.add(s.rgba);views.push(v)
 }
 // Each silhouette supplies two clipping planes at this height. A small
 // tolerance for oblique views keeps the far arm from carving out the near one.
 function ring(t){
  const cuts=views.map(v=>{
   const [a,b]=v.interval(t),pad=v.i%2?.103:v.i===4?.053:.012
   return [v.c,v.b,a-pad,b+pad]
  })
  return Array.from({length:16},(_,j)=>{
   const angle=(j-.5)*Math.PI/8,x=Math.sin(angle),z=Math.cos(angle)
   let radius=.59
   for(const [c,b,l,r] of cuts){
    const u=x*c+z*b
    if(Math.abs(u)>1e-6)radius=Math.min(radius,(u<0?l:r)/u)
   }
   return [x*radius,z*radius]
  })
 }
 function camera(j){
  if(j===8&&!skins[4])return views.find(v=>v.i===0)
  const a=j*Math.PI/8
  let best,score=-Infinity
  for(const v of views){
   const value=Math.cos(a+v.i*Math.PI/4)-(v.i%2?.205:0)
   if(value>score){score=value;best=v}
  }
  return best
 }
 return {ring,camera}
}
