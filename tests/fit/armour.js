import {Box3,Vector3} from '../../dist/t.js'
import {pose} from '../../dist/v2/play/pose.js'
import {sides,modes} from '../../dist/v2/rig-trial/motion.js'
import {prepareContacts} from '../../dist/v2/rig-trial/contacts.js'
import {shapedRobot,dimensions,keys} from '../../dist/v2/fit/shape.js'
import assert from 'node:assert/strict'

function meshData(mesh,id,position){
  const {attributes,index}=mesh.geometry
  const points=new Map(),normals=new Map()
  for(let i=0;i<(index?.count??attributes.position.count);i++){
    const j=index?index.getX(i):i
    const p=new Vector3().fromBufferAttribute(attributes.position,j).applyMatrix4(mesh.matrixWorld)
    const normal=new Vector3().fromBufferAttribute(attributes.normal,j).transformDirection(mesh.matrixWorld)
    position.push(...p)
    points.set(p.toArray().join(),p)
    normals.set(normal.toArray().map(x=>Math.round(x*1000)).join(),normal)
  }
  const bind=[...points.values()],directions=[...normals.values()]
  const vertices=bind.map(v=>v.clone()),axes=directions.map(v=>v.clone()),bounds=new Box3()
  return {id,name:id+'/'+mesh.name,vertices,axes,bounds,move(m){
    for(let i=0;i<bind.length;i++)vertices[i].copy(bind[i]).applyMatrix4(m)
    for(let i=0;i<axes.length;i++)axes[i].copy(directions[i]).transformDirection(m)
    bounds.setFromPoints(vertices)
  }}
}

// 각 메시의 실제 꼭짓점을 면 법선에 투영한다. 양쪽 형상을 분리하는 데
// 필요한 이동 거리의 상한으로, 완전히 들어가 표면이 교차하지 않는 경우도 포함한다.
function overlap(a,b){
  let depth=Infinity
  for(const axes of [a.axes,b.axes])for(const axis of axes){
    let lo=Infinity,hi=-Infinity,min=Infinity,max=-Infinity
    for(const v of a.vertices){
      const d=v.dot(axis)
      lo=Math.min(lo,d);hi=Math.max(hi,d)
    }
    for(const v of b.vertices){
      const d=v.dot(axis)
      min=Math.min(min,d);max=Math.max(max,d)
    }
    depth=Math.min(depth,max-lo,hi-min)
    if(depth<=0)return 0
  }
  return depth
}

const joins=[['root','chest'],['chest','head'],['chest','pack']]
for(const s of sides){
  for(const chain of [['root','thigh'+s,'shin'+s,'foot'+s],['chest','arm'+s,'fore'+s,'hand'+s],
    ['arm'+s,'guard'+s],['pack','wing'+s]]){
    for(let i=1;i<chain.length;i++)joins.push([chain[i-1],chain[i]])
  }
}
const pair=(a,b)=>a<b?a+' '+b:b+' '+a

export function inspect(ratios,step=1){
  const {rig,parts}=shapedRobot(ratios),meshes=[],bodies=[]
  assert.ok(rig.stride>0)
  for(const [id,group] of Object.entries(parts)){
    if(!group.children.length)continue
    const position=[]
    group.updateMatrixWorld(true)
    for(const mesh of group.children)meshes.push(meshData(mesh,id,position))
    bodies.push({id,position})
  }
  const contacts=prepareContacts(bodies)
  const peaks={},gaps=new Set()
  for(const mode of Object.keys(modes)){
    const stance={}
    for(let frame=0;frame<64;frame+=step){
      const {matrices,feet,advance}=pose(rig,mode,frame/64)
      const elements={}
      for(const [id,m] of Object.entries(matrices)){
        assert.ok(m.elements.every(Number.isFinite)&&Math.abs(m.determinant()-1)<1e-8)
        elements[id]=m.elements
      }
      const hits=new Set(contacts(elements).map(({a,b})=>pair(a,b)))
      for(const [a,b] of joins){
        if(!hits.has(pair(a,b)))gaps.add(pair(a,b))
        const pin=new Vector3(...(rig.pins[b]??rig.pins[a]))
        assert.ok(pin.clone().applyMatrix4(matrices[a]).distanceTo(pin.applyMatrix4(matrices[b]))<1e-8,pair(a,b))
      }
      for(const mesh of meshes)mesh.move(matrices[mesh.id])
      for(const s of sides){
        for(const [from,to] of [['arm','fore'],['fore','hand'],['thigh','shin'],['shin','foot']]){
          const a=new Vector3(...rig.pins[from+s]),b=new Vector3(...rig.pins[to+s])
          const length=a.distanceTo(b)
          a.applyMatrix4(matrices[from+s]);b.applyMatrix4(matrices[to+s])
          assert.ok(Math.abs(a.distanceTo(b)-length)<1e-8)
        }
        if(!feet[s].planted){delete stance[s];continue}
        const sole=meshes.find(mesh=>mesh.name==='foot'+s+'/sole')
        assert.ok(Math.abs(sole.bounds.min.y-rig.ground)<1e-6)
        const foot=new Vector3(...rig.pins['foot'+s]).applyMatrix4(matrices['foot'+s])
        assert.ok(foot.distanceTo(feet[s].target)<1e-8)
        foot.z+=advance
        stance[s]??=foot
        assert.ok(foot.distanceTo(stance[s])<1e-8)
      }
      for(let i=0;i<meshes.length;i++)for(let j=0;j<i;j++){
        const a=meshes[i],b=meshes[j]
        if(a.id===b.id||!a.bounds.intersectsBox(b.bounds))continue
        const key=pair(a.name,b.name)
        peaks[key]=Math.max(peaks[key]??0,overlap(a,b)/rig.height)
      }
    }
  }
  return {peaks,gaps:[...gaps]}
}

export function extremes(){
  const examples=[]
  for(const span of [0,1,2,3,4,5,7]){
    for(const parity of [0,1]){
      const ratios={}
      keys.forEach((key,i)=>{
        const bit=span?Math.floor(i/span)%2:0
        ratios[key]=dimensions[key][1+(bit^parity)]
      })
      examples.push(ratios)
    }
  }
  // 짧은 뼈와 큰 이웃 관절이 만나는 조합도 별도로 검사한다.
  for(const bits of ['010111001000001','011111100000111','110100000110101','000011111111111','111100000000000']){
    examples.push(Object.fromEntries(keys.map((key,i)=>[key,dimensions[key][1+Number(bits[i])]])))
  }
  return examples
}
