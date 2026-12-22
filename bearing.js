// Intersect the actual textured shell with a plane just inside the socket.
// Ignore the internal strut, including when a flared cuff hides it.
function socket(mesh,end){
 const geo=mesh.geometry,p=geo.attributes.position,start=geo.userData.shellStart
 let top=-Infinity,bottom=Infinity
 for(let i=start;i<p.count;i++){
  const y=p.getY(i)
  top=Math.max(top,y);bottom=Math.min(bottom,y)
 }
 const plane=end?bottom+.14*(top-bottom):top-.14*(top-bottom)
 let left=Infinity,right=-Infinity,near=Infinity,far=-Infinity
 for(let i=start;i<p.count;i++){
  const j=(i-start)%3===2?i-2:i+1
  const a=p.getY(i),b=p.getY(j)
  if((a>plane)===(b>plane))continue
  const t=(plane-a)/(b-a)
  const x=p.getX(i)*(1-t)+p.getX(j)*t,z=p.getZ(i)*(1-t)+p.getZ(j)*t
  left=Math.min(left,x);right=Math.max(right,x)
  near=Math.min(near,z);far=Math.max(far,z)
 }
 return {width:(right-left)*mesh.scale.x,depth:(far-near)*mesh.scale.z,
  gap:Math.max(0,end?mesh.userData.length+bottom:-top)*mesh.scale.y}
}
export function bearing(a,b,r,tri){
 const upper=socket(a,true),lower=socket(b,false)
 const w=Math.min(upper.width,lower.width),d=Math.min(upper.depth,lower.depth)
 const half=Math.max(.57*r,Math.min(1.15*r,.404*w))
 const radius=Math.min(1.2*r,Math.max(.68*r,.40*d,upper.gap+6,lower.gap+6))
 // A single mesh with a recessed collar and axle caps. The rotation axis
 // is local X. The existing pose system tracks the joint midpoint.
 const profile=[[-1,.36],[-.93,.47],[-.93,.72],[-.79,.82],[-.66,.82],[-.66,1],[.66,1],[.66,.82],[.79,.82],[.93,.72],[.93,.47],[1,.36]]
 const rings=profile.map(([x,s])=>Array.from({length:12},(_,i)=>{
  const u=i*Math.PI/6
  return [x*half,Math.cos(u)*radius*s,Math.sin(u)*radius*s]
 }))
 for(let i=0;i<12;i++){
  const j=(i+1)%12
  for(let n=1;n<rings.length;n++){
   const a=rings[n-1],b=rings[n]
   const tone=['#657381','#283443','#536071','#3a4959','#202c37','#303c49'][Math.min(n-1,11-n)]
   const shade=.91+.23*Math.cos((i+.5)*Math.PI/6)
   tri(a[i],a[j],b[j],tone,shade);tri(a[i],b[j],b[i],tone,shade)
  }
  tri([-half,0,0],rings[0][j],rings[0][i],'#19232c')
  tri([half,0,0],rings.at(-1)[i],rings.at(-1)[j],'#19232c')
 }
}
