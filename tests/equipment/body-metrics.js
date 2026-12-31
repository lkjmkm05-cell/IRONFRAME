import {Matrix3,Vector3,Box3} from '../../dist/t.js'
import {camera} from '../../dist/v2/auto9/orbit.js'
import {lens} from '../../dist/v2/auto9/lens.js'
import {pose} from '../../dist/v2/artic/motion.js'
import {cutParts} from '../../dist/v2/artic/cut.js'

// 정답 핀의 픽셀을 추정 카메라의 좌표계로 삼각측량한다. 추정 핀에 맞춰 정렬하지 않는다.
export function pinError(body,rig,scores){
  const errors={}
  for(const [key,coords] of Object.entries(body.pins)){
    if(!/^(arm|fore|hand|thigh|shin|foot)[LR]$|^head$/.test(key))continue
    const p=new Vector3(...coords).divideScalar(body.height)
    p.y-=(body.bounds.min.y+body.bounds.max.y)/2/body.height
    const a=new Float64Array(9),b=new Vector3()
    for(const {slot,matrix:m} of scores){
      const top=slot===9
      const v=camera([0,0,Math.log(top?.41:.57),top?0:-(slot-1)*Math.PI/4,top?Math.PI/2:.14,0],lens(768,1024,32),768,1024)
      const q=p.clone().applyMatrix4({elements:v.matrix})
      for(let k=0;k<2;k++){
        const u=k?q.y:q.x
        const row=[0,4,8].map(j=>m[j+k]-u*m[j+3])
        for(let x=0;x<3;x++)for(let y=0;y<3;y++)a[x*3+y]+=row[x]*row[y]
        b.addScaledVector(new Vector3(...row),u*m[15]-m[12+k])
      }
    }
    const truth=b.applyMatrix3(new Matrix3().fromArray(a).invert())
    errors[key]=truth.distanceTo(new Vector3(...rig.pins[key]))/rig.height
  }
  return Math.max(...Object.values(errors))
}

function components(parts){
  const boxes=[]
  for(const {id,position,cap} of parts){
    const ids=new Map(),points=[],parent=[]
    function find(i){while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}return i}
    function point(x,y,z){
      const key=[x,y,z].join(',')
      if(!ids.has(key)){
        ids.set(key,points.length);parent.push(points.length);points.push(new Vector3(x,y,z))
      }
      return ids.get(key)
    }
    function triangle(a,b,c){parent[find(b)]=find(a);parent[find(c)]=find(a)}
    for(let i=0;i<position.length;i+=9)triangle(...[0,3,6].map(j=>point(position[i+j],position[i+j+1],position[i+j+2])))
    for(let i=0;i<cap.length;i+=3)triangle(...cap.slice(i,i+3).map(({p})=>point(p.x,p.y,p.z)))
    const groups=new Map()
    points.forEach((p,i)=>{
      const key=find(i)
      if(!groups.has(key))groups.set(key,new Box3())
      groups.get(key).expandByPoint(p)
    })
    for(const box of groups.values())boxes.push({id,box})
  }
  return boxes
}

// 큰 조각과 닿을 가능성이 있는 상자끼리 연결한다. 상자가 겹쳐 놓친 틈은 셀 수 없다.
export function detached(packed,labels,rig,cut=cutParts){
  const groups=components(cut(packed,labels,rig)),center=new Vector3()
  const anchor=groups.reduce((best,g,i)=>g.box.getSize(center).length()>groups[best].box.getSize(center).length()?i:best,0)
  function islands(matrices){
    const boxes=groups.map(({id,box})=>{
      const b=box.clone()
      if(matrices)b.applyMatrix4(matrices[id])
      return b.expandByScalar(.0025*rig.height)
    })
    const seen=new Set([anchor]),queue=[anchor]
    for(let n=0;n<queue.length;n++)boxes.forEach((b,i)=>{
      if(!seen.has(i)&&b.intersectsBox(boxes[queue[n]])){seen.add(i);queue.push(i)}
    })
    return groups.map((_,i)=>i).filter(i=>!seen.has(i))
  }
  const rest=new Set(islands()),loose=new Set()
  for(const mode of ['idle','walk','punch','kick'])for(let i=0;i<64;i++)
    for(const n of islands(pose(rig,mode,i/64).matrices))if(!rest.has(n))loose.add(n)
  return {rest:rest.size,moving:loose.size}
}
