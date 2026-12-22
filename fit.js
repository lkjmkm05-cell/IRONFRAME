const {min,max,hypot,cos,sin,PI}=Math
const clamp=(x,a,b)=>max(a,min(b,x))
export function measure(root){
 const j=root.j,unit=5.8/root.h
 const length=i=>hypot(j[i+1][0]-j[i][0],j[i+1][1]-j[i][1])*unit
 const legs=[7,15].map(i=>length(i)+length(i+1))
 const stance=[9,17].map((i,k)=>clamp(Math.abs(j[i][0]-j[2][0])*unit,.18,min(1.3,legs[k]*.54)))
 return {stance,stride:clamp(min(...legs)/2.42,.68,1.23)}
}
// A and B identify the same equipment across views. A hidden piece uses its
// original mount. Prefer a named role over a general-purpose weapon.
export function loadout(root,skin=root){
 const mounts=root.mount.map((m,i)=>skin.slices[i+14]?skin.mount[i]:m)
 const roles=mounts.map((m,i)=>skin.slices[i+14]||root.slices[i+14]?
  (skin.roles?.[i]||root.roles?.[i]||'auto'):'none')
 function pick(role,first){
  const exact=roles.indexOf(role)
  return exact>=0?exact:roles[first]==='auto'?first:roles[1-first]==='auto'?1-first:-1
 }
 const gun=pick('gun',0),blade=pick('blade',1)
 const side=i=>mounts[i]===5?-1:mounts[i]===1?0:1
 return {mounts,gun,blade,shoot:side(gun),cut:side(blade)}
}
export function sweep(t){
 // Wind up, pass the centre on the damage frame, then recover.
 const ease=u=>(1-cos(PI*clamp(u,0,1)))/2
 return -ease(t/.3)+2*ease((t-.3)/.44)-ease((t-.74)/.26)
}
export function launchOffset(root,side,yaw){
 const i=side<0?3:11,j=root.j
 const lateral=side*clamp(Math.abs(j[i][0]-j[1][0])*5.8/root.h,.24,1.15)
 return {x:lateral*cos(yaw),z:-lateral*sin(yaw)}
}
