import * as T from '../../dist/t.js'
import {shapedRobot} from '../../dist/v2/fit/shape.js'
import {specimens} from '../fit/synthetic.js'

export const forms=['날개 없음','긴 치마','큰 백팩','넓은 어깨','SD 체형','몸에 붙인 팔','한쪽 장비']

export function bodyFixture(index,evaluation=false){
  const values=specimens(evaluation)[index%(evaluation?12:6)]
  const model=shapedRobot(values),{parts,rig}=model
  const amount=evaluation?1.12:1
  function plate(id,w,h,d,x,y,z){
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:0x4279ae}))
    mesh.position.set(x,y,z)
    parts[id].add(mesh)
  }
  if(index===0||index===4)for(const s of ['L','R'])parts['wing'+s].clear()
  if(index===1)plate('root',.14,.51*amount,.09,0,-.22,.19)
  if(index===2)plate('pack',.53*amount,.47,.32,0,0,-.16)
  if(index===3)for(const [s,k] of [['R',-1],['L',1]])plate('guard'+s,.38*amount,.23,.29,k*.10,.01,0)
  if(index===4){
    parts.head.scale.setScalar(1.65*amount)
    for(const s of ['L','R']){
      const hip=parts['thigh'+s].position.y
      for(const name of ['thigh','shin','foot']){
        const g=parts[name+s]
        g.position.y=hip+(g.position.y-hip)*.63
        g.scale.y=.63
      }
    }
  }
  if(index===5)for(const [s,k] of [['R',-1],['L',1]]){
    const pivot=parts['arm'+s].position.clone()
    for(const name of ['arm','fore','hand','guard']){
      const g=parts[name+s]
      g.rotation.z=-k*.41*amount
      g.position.sub(pivot).applyQuaternion(g.quaternion).add(pivot)
    }
  }
  if(index===6){
    parts.wingL.clear()
    plate('wingR',.19,.57*amount,.17,-.17,.08,-.12)
  }
  const root=new T.Group(),pos=[],ids=[],p=new T.Vector3()
  root.add(...Object.values(parts))
  root.updateMatrixWorld(true)
  const bounds=new T.Box3().setFromObject(root,true),height=bounds.max.y-bounds.min.y
  const pins={}
  for(const [id,g] of Object.entries(parts)){
    if(rig.pins[id])pins[id]=g.position.toArray()
    for(const mesh of g.children){
      const {index,attributes:{position}}=mesh.geometry
      for(let i=0;i<(index?.count??position.count);i++){
        p.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld)
        pos.push(p.x,p.y,p.z)
        if(i%3===0)ids.push(id)
      }
    }
  }
  const packed=new Float32Array(ids.length*24)
  packed.set(pos)
  return {root,parts,pins,ids,packed,height,bounds}
}
