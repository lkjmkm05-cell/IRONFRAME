import {Box3,Matrix4,Vector3} from '../../t.js'
import {shapeGroups} from './shape-parts.js'
import {observe,combine} from './color.js'
import {surfaces} from './project.js'
import {pose} from '../play/pose.js'
import {modes} from '../rig-trial/motion.js'

const point=new Vector3(),identity=new Matrix4()

function overlap(a,b){
  if(!a.intersectsBox(b))return 0
  return Math.min(...['x','y','z'].map(k=>Math.min(a.max[k]-b.min[k],b.max[k]-a.min[k])))
}

function movedBounds(points,matrix,box){
  box.makeEmpty()
  for(let i=0;i<points.length;i+=3)box.expandByPoint(point.fromArray(points,i).applyMatrix4(matrix))
  return box
}

// 상대 관절 좌표계에서 실제 꼭짓점으로부터 겹침 상한을 계산한다.
export function motionIssue(scene,id,shape,replaced,contact){
  const positions=Float32Array.from(shape.positions,(p,i)=>p+shape.pin[i%3])
  const bound=movedBounds(positions,identity,new Box3())
  if(contact&&!bound.intersectsBox(contact))return '관절 접촉 없음'
  const neighbors=scene.rows.filter(row=>row.id!==id)
  const moved=new Box3(),old=new Box3(),relative=new Matrix4(),inverse=new Matrix4()
  for(const mode of Object.keys(modes))for(let frame=0;frame<64;frame++){
    const {matrices}=pose(scene.rig,mode,frame/64)
    if(movedBounds(positions,matrices[id],moved).min.y<scene.rig.ground-.03*scene.rig.height)return '바닥 관통 · '+mode+' '+frame
    for(const row of neighbors){
      relative.multiplyMatrices(inverse.copy(matrices[row.id]).invert(),matrices[id])
      if(overlap(moved.copy(bound).applyMatrix4(relative),row.box)<=.03*scene.rig.height)continue
      const intrusion=overlap(movedBounds(positions,relative,moved),row.box)
      if(intrusion<=.03*scene.rig.height)continue
      const original=Math.max(0,...replaced.map(part=>overlap(movedBounds(part.points,relative,old),row.box)))
      if(intrusion-original>.03*scene.rig.height)return row.mesh.name+' 관통 · '+mode+' '+frame
    }
  }
  return null
}

export function motionSafe(...args){return !motionIssue(...args)}

export function partColors(scene,id,shape,excluded){
  if(!scene.images.every(image=>image.rgba))return {}
  const added=shapeGroups(shape,id)
  try{
    const candidates=added.map(mesh=>{
      mesh.position.fromArray(shape.pin)
      const [row]=surfaces({[id]:{children:[mesh]}})
      return {...row,key:mesh.userData.plate}
    })

    // 기존 판의 관측값도 노출 보정에 쓴다. 새 판의 색만 반출한다.
    const surroundings=scene.rows.filter(row=>!excluded.includes(row))
      .map(row=>({...row,key:row.mesh.userData.plate}))
    const list=[...surroundings,...candidates]
    const matrices=Object.fromEntries(list.map(({id})=>[id,identity]))
    const observations=scene.images.map(view=>observe(list,matrices,view))
    const colors=combine(list,observations)
    return Object.fromEntries(candidates.filter(row=>colors[row.key]).map(row=>[row.key,colors[row.key]]))
  }catch{
    return {}
  }finally{
    for(const mesh of added){mesh.geometry.dispose();mesh.material.dispose()}
  }
}
