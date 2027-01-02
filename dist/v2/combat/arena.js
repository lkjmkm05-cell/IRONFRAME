// Round towers that stop movement, shots and sight. They are taller than any
// unit can climb, so every test here is flat: a circle against a line.
export const startDistances=[10,30,60,85,90,150,190],lanes=[0,18]
const spots=startDistances.flatMap(d=>lanes.map(x=>({x,z:d/2})))

// The file lists one quarter. Mirroring it gives all four seats equal ground.
export function mirror(quarter){
  const all=new Map()
  for(const {x_m,z_m,radius_m:r} of quarter)for(const a of [1,-1])for(const b of [1,-1]){
    const x=x_m*a+0,z=z_m*b+0
    all.set(x+','+z,{x,z,r})
  }
  return [...all.values()]
}
// Where the line from a to b first meets a tower, from 0 to 1. Infinity if never.
export function meets(a,b,towers,margin=0){
  const dx=b.x-a.x,dz=b.z-a.z,long=dx*dx+dz*dz
  let first=Infinity
  for(const t of towers){
    const x=a.x-t.x,z=a.z-t.z,r=t.r+margin,out=x*x+z*z-r*r
    if(out<=0)return 0
    const side=x*dx+z*dz,root=side*side-long*out
    if(side>=0||root<=0)continue
    const at=(-side-Math.sqrt(root))/long
    if(at<=1&&at<first)first=at
  }
  return first
}
export const blocked=(a,b,towers)=>towers.length>0&&meets(a,b,towers)<Infinity
// Slides a unit back to the surface of a tower it has entered.
export function push(p,towers,radius){
  for(const t of towers){
    const dx=p.x-t.x,dz=p.z-t.z,reach=t.r+radius,d=Math.hypot(dx,dz)
    if(d>=reach)continue
    if(d<1e-9)p.x=t.x+reach
    else{p.x=t.x+dx/d*reach;p.z=t.z+dz/d*reach}
  }
  return p
}
export function layoutIssues(arena,{width,depth},{max_altitude_m,unit_height_m}){
  const towers=mirror(arena.towers),issues=[]
  if(arena.tower_height_m<=max_altitude_m+unit_height_m)issues.push('tower_height_m: 기체가 넘을 수 있는 높이입니다')
  for(const [i,a] of towers.entries()){
    const at='탑 ('+a.x+', '+a.z+')'
    if(Math.abs(a.x)+a.r>width/2||Math.abs(a.z)+a.r>depth/2)issues.push(at+': 경기장을 벗어났습니다')
    if(towers.slice(i+1).some(b=>Math.hypot(a.x-b.x,a.z-b.z)-a.r-b.r<12))issues.push(at+': 다른 탑과 12m보다 가깝습니다')
    if(spots.some(p=>Math.hypot(a.x-p.x,a.z-p.z)-a.r<5))issues.push(at+': 시작 자리와 5m보다 가깝습니다')
  }
  return issues
}
