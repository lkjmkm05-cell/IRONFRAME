import {TICK_RATE} from './config.js'
import {meets} from './arena.js'

const dt=1/TICK_RATE
export const length=p=>Math.hypot(p.x,p.y,p.z)
export const diff=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z})
export const add=(p,d,k)=>({x:p.x+d.x*k,y:p.y+d.y*k,z:p.z+d.z*k})
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
export const position=({x,y,z})=>({x,y,z})
export const direction=p=>length(p)<1e-10?{x:0,y:0,z:-1}:add({x:0,y:0,z:0},p,1/length(p))
export function turn(d,to,angle){
  const cos=Math.min(1,Math.max(-1,dot(d,to)))
  if(Math.acos(cos)<=angle)return to
  let tangent=add(to,d,-cos)
  if(length(tangent)<1e-9)tangent=Math.abs(d.y)<.9?{x:-d.z,y:0,z:d.x}:{x:0,y:d.z,z:-d.y}
  return add(add(d,d,Math.cos(angle)-1),direction(tangent),Math.sin(angle))
}
// Closest approach along the relative path, including fast crossings.
export function separation(a,b,c,d){
  const r=diff(a,c),v=diff(diff(b,d),r)
  const t=Math.max(0,Math.min(1,-dot(r,v)/(dot(v,v)||1)))
  return length(add(r,v,t))
}
export const synced=(w,r)=>r>=w.fcs_sync_min_m&&r<=w.fcs_sync_max_m
// A shot fired at a hidden target flies straight.
export function projectile(w,start,target,velocity,spread=0,hidden=false){
  let aim=diff(target,start)
  const sync=!hidden&&synced(w,length(aim))
  if(sync&&w.tracking_strength==='weak_pre_fire'){
    const offset=aim
    for(let i=0;i<6;i++)aim=add(offset,velocity,length(aim)/w.speed_initial_mps)
  }
  const d=direction(aim),c=Math.cos(spread),s=Math.sin(spread)
  return {p:position(start),dir:{x:d.x*c-d.z*s,y:d.y,z:d.z*c+d.x*s},
    speed:w.speed_initial_mps,left:w.unsync_max_range_m,w,guided:sync&&w.turn_rate_deg_per_sec>0}
}
// Only the part of the path in front of a tower can touch the target.
export function fly(b,previous,target,cut,towers=[]){
  const w=b.w
  if(cut)b.guided=false
  if(b.guided)b.dir=turn(b.dir,direction(diff(target,b.p)),w.turn_rate_deg_per_sec*Math.PI/180*dt)
  b.speed=Math.min(w.speed_max_mps,b.speed+w.accel_mps2*dt)
  let distance=Math.min(b.left,b.speed*dt)
  const old=b.p
  b.p=add(old,b.dir,distance)
  b.left-=distance
  const wall=towers.length?meets(old,b.p,towers):Infinity
  if(wall<Infinity){
    distance*=wall
    b.p=add(old,b.dir,distance)
    b.left=0
    b.wall=true
  }
  return separation(old,b.p,previous,add(previous,diff(target,previous),distance/(b.speed*dt)))
}
