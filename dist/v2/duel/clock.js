export const FIXED_DT=1/60
export const MAX_DELTA=.1

// Turns variable display frames into whole combat ticks.
export class FixedClock {
  constructor(tick){
    this.tick=tick
    this.reset()
  }
  // Call after a pause so the time spent away is not simulated.
  reset(){this.last=undefined;this.left=0}
  // Returns how far the display is between the last two ticks, from 0 to 1.
  advance(now){
    const delta=this.last===undefined?0:Math.min(MAX_DELTA,Math.max(0,(now-this.last)/1000))
    this.last=now
    this.left+=delta
    while(this.left+1e-9>=FIXED_DT){
      this.tick()
      this.left=Math.max(0,this.left-FIXED_DT)
    }
    return this.left/FIXED_DT
  }
}

const mix=(a,b,t)=>a+(b-a)*t
// State such as health or heat always comes from the newer tick.
export function interpolate(previous,current,alpha){
  const a=previous.unit,b=current.unit
  if(a.warp!==b.warp)return current
  const turn=Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw))
  const last=new Map((previous.shots??[]).map(b=>[b.id,b]))
  const blend=(p,q)=>p&&p.slot===q.slot&&p.warp===q.warp?{...q,x:mix(p.x,q.x,alpha),y:mix(p.y,q.y,alpha),z:mix(p.z,q.z,alpha)}:q
  return {...current,others:current.others?.map(u=>blend(previous.others?.find(v=>v.slot===u.slot),u)),enemy:blend(previous.enemy,current.enemy),
    shots:current.shots?.map(b=>blend(last.get(b.id),b)),unit:{...b,x:mix(a.x,b.x,alpha),y:mix(a.y,b.y,alpha),z:mix(a.z,b.z,alpha),yaw:a.yaw+turn*alpha}}
}
