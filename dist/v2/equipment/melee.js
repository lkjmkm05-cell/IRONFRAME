import {Vector3,Quaternion,Matrix4,Euler} from '../../t.js'
import {solveLeg} from '../rig-trial/motion.js'

const V=(...a)=>new Vector3(...a)
const mix=(a,b,t)=>a+(b-a)*t
function ease(t,a,b){
  const u=Math.min(1,Math.max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
const rotation=(yaw,pitch)=>new Quaternion().setFromEuler(new Euler(-pitch,yaw,0,'YXZ'))
const radians=d=>d*Math.PI/180
export const sheathTime=.86,releaseTime=.65
export const weapons={
  katana:{id:'katana',name:'카타나',label:'칼베기',impact:.20,duration:.55,reach:5.25,halfAngle:radians(78),damage:2,push:1.05,attack:katana,draw:drawCut}
}

// 다리와 골반은 이미 계산한 지지 자세를 쓴다. 등짐과 어깨도 몸통과 함께 돈다.
function twist(rig,m,yaw,lean){
  const pivot=V(...rig.pins.chest).applyMatrix4(m.chest)
  const spin=new Matrix4().makeRotationFromQuaternion(rotation(yaw,-lean))
  spin.setPosition(pivot.clone().sub(pivot.clone().applyMatrix4(spin)))
  for(const key of Object.keys(m))if(/^(chest|head|pack|arm|fore|hand|guard|wing)/.test(key))m[key]=m[key].clone().premultiply(spin)
  const head=V(...rig.pins.head).applyMatrix4(m.head)
  const look=new Matrix4().makeRotationY(-.75*yaw)
  m.head.premultiply(look.setPosition(head.clone().sub(head.clone().applyMatrix4(look))))
}
function arm(rig,m,side,target,weight){
  const [a,b,c]=['arm','fore','hand'].map(k=>V(...rig.pins[k+side]))
  const shoulder=a.clone().applyMatrix4(m.chest),hand=c.clone().applyMatrix4(m['hand'+side])
  if(!weight)return hand
  const goal=hand.lerp(target,weight)
  const p=solveLeg(a,b,c,shoulder,goal,V(side==='R'?-1:1,-.72,-.36))
  m['arm'+side]=p.upper;m['fore'+side]=p.lower;m['hand'+side]=p.lower.clone()
  const plate=m['guard'+side]
  const q=new Quaternion().setFromRotationMatrix(plate).slerp(new Quaternion().setFromRotationMatrix(p.upper),weight*.64)
  plate.makeRotationFromQuaternion(q).setPosition(shoulder.sub(a.applyMatrix4(plate)))
  return p.end
}

// 손의 목표는 골반 기준 기체 키의 비율, 날의 방향은 +Z에서 잰다.
function katana(t){
  const wind=ease(t,0,.115),cut=ease(t,.112,.248),back=ease(t,.335,.55)
  const power=wind*(1-back)
  return {power,yaw:mix(-.58,.76,cut)*power,lean:mix(-.1,.22,cut)*power,
    hand:V(-.307,.278,.155).lerp(V(.105,.036,.36),cut),
    blade:rotation(mix(-1.26,.96,cut),mix(.665,-.79,cut))}
}
function drawCut(t){
  const grab=ease(t,0,.09),pull=ease(t,.09,.145),cut=ease(t,.145,.235),back=ease(t,.336,.55)
  const power=grab*(1-back)
  return {power,yaw:mix(1.13,-.38,cut)*power,lean:mix(.19,-.08,cut)*power,
    hand:V(.10,.105,.395).lerp(V(-.36,.25,.19),cut*cut),
    blade:rotation(mix(2.99,-1.18,cut),mix(-.25,.53,cut**4)),slide:pull*(1-ease(t,.145,.25)),pull,gripped:t>=.09}
}

// 역순으로 손잡이를 입구에 맞춘 뒤 손만 놓는다.
function sheathe(t){
  const lift=ease(t,0,.28),insert=ease(t,.28,releaseTime),release=ease(t,releaseTime,sheathTime)
  const power=lift*(1-release)
  return {power,yaw:1.13*power,lean:.19*power,hand:V(.10,.105,.395),
    blade:rotation(2.99,-.25),slide:lift*(1-insert),pull:1-insert,gripped:t<=releaseTime}
}

export function meleePose(rig,m,weapon,state,gear){
  const {move,age=0}=state,{sheath,offset,edgeLength,angle}=gear,H=rig.height
  const root=V(...rig.pins.root).applyMatrix4(m.root)
  const at=v=>root.clone().addScaledVector(v,H)
  const path=move==='attack'?weapon.attack(age):move==='draw'&&sheath?weapon.draw(age):
    move==='sheathe'&&sheath?sheathe(age):null
  const power=path?.power??0
  if(power){
    twist(rig,m,path.yaw,path.lean)
    // 몸통이 돌아도 왼팔은 칼집 바깥으로 열어 둔다.
    if(sheath)arm(rig,m,'L',at(V(.325,.13,-.115)),power)
  }
  const ready=rotation(-.23,.24+radians(angle))
  let blade=ready,grip=V(...rig.pins.handR).applyMatrix4(m.handR),open=1,mouth,caseRotation
  if(sheath){
    caseRotation=rotation(3.045,-.23+radians(sheath.angle))
    mouth=at(V(.163+sheath.x,.002+sheath.y,.116+sheath.z))
    const dock=mouth.clone().sub(offset.clone().applyQuaternion(caseRotation))
    // 짧은 팔에서도 손잡이가 순간 이동하지 않도록 같은 도달 한계를 입구에도 적용한다.
    const a=V(...rig.pins.armR),b=V(...rig.pins.foreR),c=V(...rig.pins.handR)
    const chest=V(...rig.pins.chest).applyMatrix4(m.root)
    const shoulder=a.clone().applyMatrix4(m.root).sub(chest).applyQuaternion(rotation(1.13,-.19)).add(chest)
    const reach=a.distanceTo(b)+b.distanceTo(c)
    dock.sub(shoulder).clampLength(Math.abs(a.distanceTo(b)-b.distanceTo(c))+.001*H,reach-.001*H).add(shoulder)
    mouth.copy(dock).add(offset.clone().applyQuaternion(caseRotation))
    if(move==='stowed'||path?.pull!==undefined){
      open=path?.pull??0
      if(path){
        const target=dock.clone().lerp(at(path.hand),open)
        grip=arm(rig,m,'R',target,power)
      }
      if(!path?.gripped){grip=dock;blade=caseRotation}
      else{
        blade=caseRotation.clone().slerp(path.blade,open).slerp(ready,1-power)
        // 납도할 때 최단 회전이 등 뒤로 넘어가지 않게 왼쪽 바깥을 거친다.
        if(move==='sheathe'&&age<.28)blade=rotation(mix(-.23,2.99,power),mix(.24+radians(angle),-.25,power))
        // 칼이 빠지는 동안 칼집을 뒤로 물린다. 입구와 잘라 보일 단면을 같은 점에서 구한다.
        if(open<1){
          mouth.copy(grip).add(offset.clone().add(V(0,0,edgeLength*open)).applyQuaternion(blade))
          caseRotation=blade
        }else if(path.slide){
          const far=at(V(.10,.105,.395)).add(offset.clone().add(V(0,0,edgeLength)).applyQuaternion(rotation(2.99,-.25)))
          mouth.lerp(far,path.slide)
          caseRotation.slerp(rotation(2.99,-.25),path.slide)
        }
      }
    }
  }
  if(path&&path.pull===undefined){
    grip=arm(rig,m,'R',at(path.hand),power)
    blade=ready.clone().slerp(path.blade,power)
  }
  return {grip,blade,mouth,caseRotation,open,trail:(move==='attack'||move==='draw')&&age>=(move==='draw'?.145:weapon.impact-.095)&&age<weapon.impact+.14}
}

export function preview(weapon,mode,time,sheath){
  if(!weapon)return
  if(mode==='punch'||mode==='draw'||mode==='sheathe'){
    const duration=mode==='sheathe'?sheathTime:weapon.duration
    return {move:mode==='punch'?'attack':mode,age:Math.min(duration,time%(duration+.46))}
  }
  return {move:sheath?'stowed':'ready'}
}
