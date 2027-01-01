import {Vector3} from '../../t.js'
import {pose} from '../play/pose.js'
import {sides} from '../rig-trial/motion.js'

// At bind time, intersect the reachable stride ranges of both planted legs.
// The walk solver keeps the pelvis independent of stride and only translates
// the ankle target along Z. Use target, never the IK-clamped end position.
// Return zero if the measured pins/sole levels admit no positive stride.
export function safeStride(rig){
  const requested=rig.stride
  if(!(requested>0&&Number.isFinite(requested)))return 0
  const legs=sides.map(side=>{
    const pin=id=>new Vector3(...rig.pins[id+side])
    const hip=pin('thigh'),knee=pin('shin'),ankle=pin('foot')
    const a=hip.distanceTo(knee),b=knee.distanceTo(ankle)
    // Same extension and folding tolerances as solveLeg.
    return {side,hip,ankle,min:Math.abs(a-b)+1e-6,max:a+b-1e-6}
  })
  let lo=0,hi=Infinity
  const folded=[]
  // Also sample the end of each support phase just before toe-off.
  const phases=Array.from({length:128},(_,i)=>i/128)
  phases.push(.58-1e-8,.08-1e-8)
  for(const t of phases){
    const {feet,matrices}=pose(rig,'walk',t)
    for(const {side,hip,ankle,min,max} of legs){
      if(!feet[side].planted)continue
      const start=hip.clone().applyMatrix4(matrices.root)
      const goal=feet[side].target
      const k=(goal.z-ankle.z)/requested,z=ankle.z-start.z
      const xy=(goal.x-start.x)**2+(goal.y-start.y)**2
      if(xy>max*max)return 0
      if(Math.abs(k)<1e-12){
        if(xy+z*z>max*max||xy+z*z<min*min)return 0
        continue
      }
      // min² <= xy + (z + k*stride)² <= max²
      const center=-z/k,r=Math.sqrt(max*max-xy)/Math.abs(k)
      lo=Math.max(lo,center-r)
      hi=Math.min(hi,center+r)
      if(hi<lo||lo>requested)return 0
      if(xy<min*min){
        const d=Math.sqrt(min*min-xy)/Math.abs(k)
        folded.push([center-d,center+d])
      }
    }
  }
  // Keep a small margin between sampled phases without applying a new
  // penalty when a previously fitted rig is checked a second time.
  let stride=Math.min(requested,hi-.01*(hi-lo))
  for(const [a,b] of folded.sort((u,v)=>v[1]-u[1])){
    if(stride>a&&stride<b)stride=a
  }
  return stride>=lo?stride:0
}

// 곧게 편 다리로 두 발의 높이 차이를 메우지 못하면 걸을 때 골반을 필요한 만큼만 낮춘다.
// 발바닥 높이는 관절 핀으로 고칠 수 없으므로, 여기서 걸음을 찾지 못해도 0을 돌려주지 않는다.
export function walkable(rig){
  const want=rig.stride,free=safeStride({...rig,sink:0})
  if(free>=.25*want)return {stride:free,sink:0}
  let best={stride:free,sink:0}
  for(let i=1;i<=24;i++){
    const sink=i*.005,stride=safeStride({...rig,sink})
    if(stride>best.stride)best={stride,sink}
    if(stride>=.5*want)break
  }
  return best.stride>=.1*want?best:{stride:.5*want,sink:best.sink}
}
