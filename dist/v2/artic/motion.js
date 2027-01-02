import {Matrix4,Quaternion,Vector3} from '../../t.js'
import {pose as play} from '../play/pose.js'
import {solveLeg} from '../rig-trial/motion.js'
import {hover} from './hover.js'

const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const rotation=m=>new Quaternion().setFromRotationMatrix(m)
function around(q,v){
  const m=new Matrix4().makeRotationFromQuaternion(q)
  return m.setPosition(v.clone().sub(v.clone().applyMatrix4(m)))
}

// 거의 곧게 선 다리는 골반이 키의 1%만 어긋나도 무릎이 10도 넘게 돌아 관절이 벌어진다.
// 대기 자세에서는 골반을 양발이 움직인 만큼만 옮겨 찍은 자세를 지키고, 숨 쉬는 폭만 남긴다.
function stand(rig,phase,state){
  const m=state.matrices,H=rig.height,wave=Math.sin(2*Math.PI*phase)
  const shift=['R','L'].reduce((sum,s)=>{
    const hip=new Vector3(...rig.pins['thigh'+s]),foot=rig.pins['foot'+s]
    return sum+(state.feet[s].target.y-foot[1]-hip.clone().applyMatrix4(m.root).y+hip.y)/2
  },0)
  const rise=new Matrix4().makeTranslation(0,shift+H*.0002*(wave-1),0)
  const legs=new Set(['R','L'].flatMap(s=>['thigh','shin','foot'].map(k=>m[k+s])))
  for(const part of new Set(Object.values(m)))if(!legs.has(part))part.premultiply(rise)
  for(const s of ['R','L']){
    const [a,b,c]=['thigh','shin','foot'].map(k=>new Vector3(...rig.pins[k+s]))
    // 무릎은 찍은 방향 그대로 굽힌다.
    const line=c.clone().sub(a).normalize(),bend=b.clone().sub(a)
    bend.addScaledVector(line,-bend.dot(line))
    if(bend.length()<1e-4*H)bend.set(0,0,1)
    const leg=solveLeg(a,b,c,a.clone().applyMatrix4(m.root),state.feet[s].target,bend.normalize())
    m['thigh'+s]=leg.upper
    m['shin'+s]=leg.lower
    m['foot'+s]=m['foot'+s].clone().premultiply(new Matrix4().makeTranslation(...leg.end.clone().sub(state.feet[s].end)))
    state.feet[s].end=leg.end
  }
  return state
}

// Open the guard around the fitted shoulder and let its armour follow the
// upper arm during strikes. The hand, forearm and arm remain a rigid chain.
export function pose(rig,mode,phase){
  if(rig.anatomy?.skirt)return hover(rig,mode,phase)
  const state=play(rig,mode,phase)
  if(mode==='idle')return stand(rig,phase,state)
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
