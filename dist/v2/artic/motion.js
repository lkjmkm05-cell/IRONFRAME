import {Matrix4,Quaternion,Vector3} from '../../t.js'
import {pose as play} from '../play/pose.js'

const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const rotation=m=>new Quaternion().setFromRotationMatrix(m)
function around(q,v){
  const m=new Matrix4().makeRotationFromQuaternion(q)
  return m.setPosition(v.clone().sub(v.clone().applyMatrix4(m)))
}

// Open the guard around the fitted shoulder and let its armour follow the
// upper arm during strikes. The hand, forearm and arm remain a rigid chain.
export function pose(rig,mode,phase){
  const state=play(rig,mode,phase)
  if(mode!=='punch'&&mode!=='kick')return state
  const m=state.matrices
  const t=phase-Math.floor(phase)
  const guard=ease((t-.005)/.165)-ease((t-.74)/.25)
  if(!guard)return state
  const pin=id=>new Vector3(...rig.pins[id]).applyMatrix4(m[id])
  const swing=around(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),.2*guard),pin('armL'))
  for(const k of ['armL','foreL','handL'])m[k].premultiply(swing)
  for(const side of mode==='punch'?['L','R']:['L']){
    const arm='arm'+side,plate=m['guard'+side]
    const follow=rotation(plate).slerp(rotation(m[arm]),guard).multiply(rotation(plate).invert())
    plate.premultiply(around(follow,pin(arm)))
  }
  // Bias the raised foot outward around the hip. Never turn a planted foot.
  if(mode==='kick'&&!state.feet.R.planted){
    const lift=ease((t-.125)/.24)-ease((t-.68)/.21)
    const turn=around(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-.38*lift),pin('thighR'))
    for(const k of ['thighR','shinR','footR'])m[k].premultiply(turn)
    state.feet.R.end.applyMatrix4(turn)
    state.feet.R.target.applyMatrix4(turn)
  }
  return state
}
