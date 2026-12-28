// Combat adjustments are layered on the trial solver so the original
// measurements can still be compared against an unchanged baseline.
import { Euler, Matrix4, Quaternion, Vector3 } from '../../t.js'
import { pose as trialPose, solveLeg, modes } from '../rig-trial/motion.js'

const V=(...a)=>new Vector3(...a)
const shift=p=>new Matrix4().makeTranslation(...p)
function rotateAt(p,rotation,goal=p) {
  return shift(goal).multiply(rotation).multiply(shift(p.clone().negate()))
}
const smooth=t=>t<0?0:t>1?1:t*t*(3-2*t)
const pulse=(t,a,b,c,d)=>smooth((t-a)/(b-a))-smooth((t-c)/(d-c))
const quat=m=>new Quaternion().setFromRotationMatrix(m)

// Anchor both ends of a rigid fingerless gauntlet to the wrist. Keep the
// knuckles pointing downrange while the elbow drops back into guard.
function punch(rig,t,m){
  const {armR,foreR,handR}=rig.pins
  const a=V(...armR),b=V(...foreR),c=V(...handR)
  const shoulder=a.clone().applyMatrix4(m.chest)
  const reach=a.distanceTo(b)+b.distanceTo(c)
  const ready=pulse(t,.015,.22,.72,.995)
  if(!ready)return
  const drive=pulse(t,.235,.43,.475,.737)
  const current=c.clone().applyMatrix4(m.handR)
  const target=shoulder.clone().addScaledVector(V(-.48+.64*drive,-.37+.27*drive,.69+.21*drive),reach)
  const wrist=current.lerp(target,ready)
  const p=solveLeg(a,b,c,shoulder,wrist,V(-.94+.24*drive,-1,-.32))
  const direction=V(.045,.14*(1-drive),1).normalize()
  const fist=new Quaternion().setFromUnitVectors(c.clone().sub(b).normalize(),direction)
  // Align the fist to the forearm on extension without transferring torso
  // twist into the strike direction.
  const q=quat(p.lower).slerp(fist,ready*(.35+.59*drive))
  m.armR=p.upper
  m.foreR=p.lower
  m.handR=rotateAt(c,new Matrix4().makeRotationFromQuaternion(q),p.end)
  m.guardR=m.chest.clone().multiply(rotateAt(a,new Matrix4().makeRotationX(-.56*ready)))
  m.head=m.chest.clone().multiply(rotateAt(V(...rig.pins.head),new Matrix4().makeRotationY(-.065*drive)))
}
function kick(rig,t,state){
  const m=state.matrices
  const lift=pulse(t,.125,.365,.68,.89)
  if(!lift)return
  const drive=pulse(t,.37,.52,.56,.737)
  const a=V(...rig.pins.thighR),b=V(...rig.pins.shinR),c=V(...rig.pins.footR)
  const start=a.clone().applyMatrix4(m.root)
  const target=c.clone().addScaledVector(V(.075,.067+.141*drive,.123+.26*drive),rig.height*lift)
  target.y+=rig.ground-rig.soles.R
  const p=solveLeg(a,b,c,start,target,V(-.14-.29*lift,.55*lift,1))
  m.thighR=p.upper
  m.shinR=p.lower
  m.footR=rotateAt(c,new Matrix4().makeRotationX(lift*(.13-.82*drive)),p.end)
  state.feet.R={target,end:p.end,planted:false}
  const angle=Math.atan2(p.knee.z-start.z,start.y-p.knee.y)
  const swivel=Math.min(1.24,Math.max(0,(angle-.21)*.77+.38*lift))
  // The hip plate opens sideways before the shin extends beneath it.
  const plate=new Matrix4().makeRotationZ(-.22*lift)
    .multiply(new Matrix4().makeRotationX(-swivel))
    .multiply(new Matrix4().makeRotationZ(-.17*drive))
    .multiply(new Matrix4().makeRotationFromEuler(new Euler(-.16*drive,.28*drive,-.26*drive)))
  m.skirtR=m.root.clone().multiply(rotateAt(V(...rig.pins.skirtR),plate))
}
export function pose(rig,mode,time){
  const t=time-Math.floor(time)
  const state=trialPose(rig,mode,t)
  if(mode==='punch')punch(rig,t,state.matrices)
  if(mode==='kick')kick(rig,t,state)
  return state
}

// Preserve the engine's animation clock and hit callbacks. Only the visual
// clock is remapped so extension and contact happen in the same update.
export function attackPhase(kind,age){
  const [impact,end]=kind==='punch'?[.175,.42]:[.31,.65]
  const peak=modes[kind].peak
  return Math.min(1,age<=impact?peak*age/impact:peak+(1-peak)*(age-impact)/(end-impact))
}
