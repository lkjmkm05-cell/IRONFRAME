// 로봇과 함께 저장한 칼, 총, 방패를 대전 로봇에 붙인다.
// 무기는 모습일 뿐이다. 피해, 사거리, 판정 크기는 combat/의 수치만 따른다.
import {Matrix4,Quaternion,Euler,Vector3} from '../../t.js'
import {equipment,mountTransform} from '../equipment/mount.js'
import {model,sample} from '../equipment/models.js'
import {coordinates,endPoint,place,ribbon} from '../equipment/blade.js'

const labels={blade:'칼',gun:'총',shield:'방패',sheath:'칼집'}
const fits={right:['blade','gun'],left:['shield'],sheath:['sheath']}
// 내장 무기의 길이는 키의 비율이다. 사진 칼의 기본 길이는 0.48이다.
const lengths={saber:.65,katana:.78}

function holdBlade(actor,{mesh,item,id}){
  const {rig}=actor,scale=item.adjust.scale*(item.builtin?lengths[item.kind]/.48:1)
  const base=mountTransform({...item,adjust:{...item.adjust,scale}},rig,'handR')
  const pin=new Vector3(...rig.pins.handR),tip=endPoint(item).applyMatrix4(base)
  const direction=tip.clone().sub(pin).normalize(),edge=new Vector3(0,-1,0).transformDirection(base)
  edge.addScaledVector(direction,-edge.dot(direction)).normalize()
  const basis=new Matrix4().makeBasis(direction,edge,direction.clone().cross(edge))
  const trail=ribbon(actor.body.children[0],item.kind==='saber'?0xff8aca:undefined)
  mesh.matrix.copy(base)
  actor.arms.blade={tip,pin,rest:new Quaternion().setFromRotationMatrix(basis).invert()}
  // cutting은 베는 동안의 시각이다. 그때만 칼끝의 자취를 남긴다.
  actor.blade={cutting:null,apply(m){
    // 손 파츠가 없어 팔에 붙인 칼도 손의 움직임을 따른다.
    if(id!=='handR')mesh.matrix.copy(m[id]).invert().multiply(m.handR).multiply(base)
    mesh.matrixWorldNeedsUpdate=true
    trail.update(this.cutting,tip.clone().applyMatrix4(m.handR),pin.clone().applyMatrix4(m.handR))
  }}
}
// 칼은 뽑은 채로 싸운다. 칼집은 왼쪽 허리에 보이기만 한다.
function hangSheath(actor,{mesh,item,id}){
  const {rig}=actor,{x=0,y=0,z=0,angle}=item.adjust
  const mouth=new Vector3(.163+x,.002+y,.116+z).multiplyScalar(rig.height).add(new Vector3(...rig.pins.root))
  const turn=new Quaternion().setFromEuler(new Euler(.23-angle*Math.PI/180,3.045,0,'YXZ'))
  place({mesh,id},{[id]:new Matrix4()},mouth,turn,coordinates(item,rig.height))
}
function wear(actor,held){
  const {type}=held.item
  actor.mounts.get(held.id).add(held.mesh)
  if(type==='blade')holdBlade(actor,held)
  else if(type==='gun')actor.arms.gun=held
  else if(type==='shield')actor.arms.shield=held
  else hangSheath(actor,held)
}
// 붙이지 못한 무기만 빼고 출격한다. 빠진 무기의 이름을 돌려준다.
export async function arm(actor,slots={},load=equipment){
  actor.arms={}
  const missing=[]
  for(const key of ['right','left','sheath']){
    const item=slots[key]
    if(!item||key==='sheath'&&slots.right?.kind!=='katana')continue
    let held
    try{
      if(!fits[key].includes(item.type))throw Error('맞지 않는 자리입니다.')
      held=await load(actor,item)
      wear(actor,held)
    }catch(error){
      console.warn(labels[item.type]??key,error)
      held?.dispose()
      missing.push(labels[item.type]??'무기')
    }
  }
  return missing
}
// 봇은 내장 빔 세이버를 든다.
export function armBot(actor){
  actor.arms={}
  const item=sample('blade','saber'),mesh=model(item)
  mesh.matrixAutoUpdate=false
  mesh.userData.gear=true
  wear(actor,{mesh,item,id:['handR','foreR','armR'].find(id=>actor.mounts.has(id))})
  return actor
}
