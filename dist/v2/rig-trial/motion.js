// All authored pins are in the original common frame, Y up, +Z forward.
// Every part has exactly one rigid delta matrix. No bind pose is rescaled.
import {Vector3 as V, Quaternion as Q, Matrix4 as M, Euler} from '../../t.js'

export const modes = {
  idle: {label:'대기', period:3.2, peak:.25},
  walk: {label:'걷기', period:1.38, peak:.78},
  punch: {label:'주먹', period:1.55, peak:.4375},
  kick: {label:'발차기', period:1.95, peak:.53125}
}
export const sides=['R','L']
const TAU=Math.PI*2,clamp=(x,l=0,r=1)=>Math.min(r,Math.max(l,x))
function smooth(t){ t=clamp(t);return t*t*(3-2*t) }
function pulse(t,a,b,c,d){return smooth((t-a)/(b-a))-smooth((t-c)/(d-c))}
const move=(x,y,z)=>new M().makeTranslation(x,y,z)
function turn(base,p,x=0,y=0,z=0){
  const m=new M().makeRotationFromEuler(new Euler(x,y,z,'YZX'))
  return base.clone().multiply(move(...p)).multiply(m).multiply(move(-p.x,-p.y,-p.z))
}
function link(a,b,c,d){
  const q=new Q().setFromUnitVectors(b.clone().sub(a).normalize(),d.clone().sub(c).normalize())
  return move(...c).multiply(new M().makeRotationFromQuaternion(q)).multiply(move(-a.x,-a.y,-a.z))
}

// The knee points toward the projected pole. Clamp unreachable targets, then
// use the attained ankle (not the requested one) in contact measurements.
export function solveLeg(a,b,c,start,goal,pole) {
  const u=a.distanceTo(b),v=b.distanceTo(c)
  const n=goal.clone().sub(start),len=n.length()
  if(Math.min(u,v,len)<1e-7) throw Error('다리 관절 핀의 간격을 확인하세요.')
  n.divideScalar(len)
  const d=clamp(len,Math.abs(u-v)+1e-6,u+v-1e-6)
  const end=start.clone().addScaledVector(n,d)
  const along=(u*u-v*v+d*d)/(2*d)
  const bend=pole.clone().addScaledVector(n,-pole.dot(n))
  if(bend.lengthSq()<1e-10)bend.set(1,0,0).addScaledVector(n,-n.x)
  if(bend.lengthSq()<1e-10)bend.set(0,1,0).addScaledVector(n,-n.y)
  const knee=start.clone().addScaledVector(n,along).addScaledVector(bend.normalize(),Math.sqrt(Math.max(0,u*u-along*along)))
  return {end,knee,upper:link(a,b,start,knee),lower:link(b,c,knee,end)}
}

export function pose(rig,mode,t) {
  const H=rig.height
  const bind=Object.fromEntries(Object.entries(rig.pins).map(([id,p])=>[id,new V(...p)]))
  const t0=t-Math.floor(t),phase=t0*TAU,walk=mode==='walk'?1:0
  const punch=mode==='punch'?pulse(t0,.285,.43,.47,.7):0
  const wind=mode==='punch'?pulse(t0,.04,.235,.27,.405):0
  const guard=(mode==='punch'||mode==='kick')?pulse(t0,.005,.17,.74,.99):0
  const lift=mode==='kick'?pulse(t0,.125,.365,.68,.89):0
  const kick=mode==='kick'?pulse(t0,.37,.52,.56,.737):0
  const stride=H*rig.stride,advance=walk*stride*t0
  const hipX=H*(.108*lift-.022*walk*Math.sin(phase)+.018*wind-.015*punch)
  const hipY=H*(-.004+.0018*Math.sin(phase)-walk*(.014+(rig.sink||0)+.005*Math.cos(2*phase))-.018*guard-.012*punch-.01*lift)
  const hipZ=H*(.031*punch-.015*wind-.01*lift)
  const hipYaw=.095*punch+.14*kick-.055*walk*Math.cos(phase)
  const level=(rig.soles.L-rig.soles.R) * (1-walk) * (1-guard)
  const roll=-Math.atan2(level,bind.thighL.x-bind.thighR.x)
  const root=turn(move(hipX,hipY+level*.5,hipZ),bind.root,0,hipYaw,roll)
  const yaw=.32*punch-.26*wind+.115*walk*Math.cos(phase)-.26*lift
  const chest=turn(root,bind.chest,.022*Math.sin(phase)+.12*punch-.175*lift+.07*walk,yaw,.04*walk*Math.sin(phase)-.045*lift-roll)
  const matrices={root,chest,head:turn(chest,bind.head,-.045*Math.sin(phase)+.1*lift,-.24*yaw),pack:chest}
  const feet={}
  for(const side of sides) {
    const R=side==='R',sign=R?-1:1
    const u=(t0+(R?0:.5))%1
    const pin=name=>bind[name+side]
    const swing=walk*Math.cos(u*TAU-.24)
    const breath=.021*Math.sin(phase)
    const shoulder=R?1.5*punch-.33*wind:.31*guard-.6*punch
    const flex=R?.77*guard-1.13*punch:1.1*guard-.31*punch
    const x=clamp(-shoulder-.26*lift+.48*swing+breath,-1.67,.63)
    const arm=turn(chest,pin('arm'),x,-sign*(.14*guard-.04*punch),sign*(.06*guard+.065*punch+.04*walk))
    const elbow=turn(arm,pin('fore'),clamp(-.086-.24*walk*(1-swing)-flex,-1.65,0))
    matrices['arm'+side]=arm
    matrices['fore'+side]=elbow
    matrices['hand'+side]=turn(elbow,pin('hand'),.035*guard)
    matrices['guard'+side]=turn(chest,pin('arm'),x*.40,0,sign*(.10*Math.abs(x)+.085*guard))
    matrices['wing'+side]=turn(chest,pin('wing'),.018*Math.sin(phase)-.045*guard,sign*.023*guard)
    const a=pin('thigh'),b=pin('shin'),c=pin('foot'),start=a.clone().applyMatrix4(root)
    const target=c.clone()
    const air=walk*clamp((u-.58)/.42),rise=Math.sin(air*Math.PI)**2
    // A support foot remains fixed in world space as the tracking camera moves.
    const dz=walk*stride*(.29-u+smooth(air))
    target.y+=rig.ground-rig.soles[side]+.051*H*rise
    target.z+=dz
    let pitch=.16*rise*Math.sin(TAU*air)
    if(R&&lift>0) {
      target.x+=H*.061*lift
      target.y+=H*lift*(.115+.205*kick)
      target.z+=H*lift*(.132+.295*kick)
      pitch=lift*(.32-1.55*kick)
    }
    const solved=solveLeg(a,b,c,start,target,new V(sign*(.14+(R?.40*lift:0)),R?lift*.8:0,1))
    matrices['thigh'+side]=solved.upper
    matrices['shin'+side]=solved.lower
    matrices['foot'+side]=turn(move(...solved.end.clone().sub(c)),c,pitch)
    const angle=Math.atan2(solved.knee.z-start.z,start.y-solved.knee.y)
    matrices['skirt'+side]=turn(root,pin('skirt'),-clamp((angle-.21)*.77+(R?.53*lift:0),0,1.39),0,sign*.17*lift)
    feet[side]={planted:!air&&!(R&&lift>0),target,end:solved.end}
  }
  return {matrices,feet,advance}
}
