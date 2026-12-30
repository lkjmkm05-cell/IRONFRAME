import {Box3,Group,Matrix4,Vector3} from '../t.js'
import {createRobot} from './robot.js'
import {sides} from './rig-trial/motion.js'

const centerMeshes={
  root:['waist','waist-ring','pelvis','belt','buckle'],
  chest:['spine','intake-rim','radiator','radiator-fin','pectoral'],
  head:['neck','collar','sensor-housing','hood','sensor-band','optical-ring','lens','jaw','receiver','receiver-cap'],
  pack:['flight-pack','thruster','nozzle','exhaust']
}
const sideMeshes={
  arm:['clavicle','upper-arm','bicep'],
  fore:['elbow','elbow-cap','forearm','gauntlet'],
  hand:['wrist','hand','knuckles'],
  thigh:['hip','thigh','thigh-plate'],
  shin:['knee','knee-cap','knee-guard','shin','greave'],
  foot:['ankle','boot','toe','sole'],
  skirt:[],
  wing:['wing-hinge','upper-wing','lower-wing','wing-spar'],
  guard:['shoulder','shoulder-inset','shoulder-bolt']
}
const weaponMeshes=new Set(['grip','breech','barrel','band','muzzle'])
const centerParts=Object.fromEntries(Object.entries(centerMeshes).flatMap(([id,names])=>names.map(name=>[name,id])))
const sideParts=Object.fromEntries(Object.entries(sideMeshes).flatMap(([id,names])=>names.map(name=>[name,id])))

export function createBaseRobotRig(){
  const robot=createRobot()
  const pins={root:[0,.068,0],chest:[0,.306,-.013],head:[0,.679,0],pack:[0,.458,-.235]}
  const sidePins={
    arm:[.286,.527,0],fore:[.473,.216,.01],hand:[.535,-.086,.085],
    thigh:[.156,-.035,0],shin:[.198,-.421,.015],foot:[.245,-.844,0],
    skirt:[.156,.068,.12],wing:[.186,.467,-.265]
  }
  for(const side of sides){
    for(const [id,[x,y,z]] of Object.entries(sidePins))pins[id+side]=[side==='R'?-x:x,y,z]
  }
  const keys=[...Object.keys(pins),'guardR','guardL']
  const parts=Object.fromEntries(keys.map(id=>{
    const group=new Group()
    group.name=id
    group.position.fromArray(pins[id]||pins['arm'+id.at(-1)])
    return [id,group]
  }))
  const bounds=new Box3(),box=new Box3(),center=new Vector3()
  const soles={L:Infinity,R:Infinity}
  const meshes=[]
  robot.traverse(mesh=>{
    if(!mesh.isMesh)return
    box.setFromObject(mesh,true)
    const x=box.getCenter(center).x
    const side=x<0?'R':'L'
    const weapon=mesh.parent.name==='lance'&&weaponMeshes.has(mesh.name)
    const sidePart=sideParts[mesh.name]
    const id=weapon?'hand'+side:centerParts[mesh.name]||(sidePart&&x!==0&&sidePart+side)
    if(!Object.hasOwn(parts,id)||(!weapon&&mesh.parent!==robot))
      throw Error('기본 로봇의 미배정 메시: '+mesh.name)
    meshes.push({id,mesh,weapon})
    if(weapon)return
    bounds.union(box)
    if(id==='foot'+side)soles[side]=Math.min(soles[side],box.min.y)
  })
  // 각 부품 원점을 관절에 두고, 원본 메시의 배치와 재질을 보존한다.
  const local=new Matrix4()
  for(const {id,mesh,weapon} of meshes){
    if(weapon)continue
    const part=parts[id]
    local.makeTranslation(-part.position.x,-part.position.y,-part.position.z).multiply(mesh.matrixWorld)
    local.decompose(mesh.position,mesh.quaternion,mesh.scale)
    // 같은 이름의 원판이나 방열판도 관절 안에서 생성된 순서가 다르다.
    mesh.userData.plate=id+':'+part.children.length
    part.add(mesh)
  }
  // 가슴 옆 장갑은 몸통과 함께 움직이고, 독립된 견갑은 어깨 핀을 사용한다.
  const extent=bounds.getSize(new Vector3())
  const rig={pins,keys,soles,covers:{},ground:bounds.min.y,height:extent.y,width:extent.x,stride:.27}
  return {rig,parts}
}
