import {Box3,Vector3} from '../../dist/t.js'
import {sceneFor,evidence,recoverPart,releaseScene,attempt} from '../../dist/v2/fit/part-shapes.js'
import {motionIssue,partColors} from '../../dist/v2/fit/part-check.js'

const point=new Vector3()

// 손에서 떨어진 볼륨과 몸쪽으로 자라난 볼륨은 무기 후보가 될 수 없다.
function handWeapon(scene,id){
  const palm=scene.rows.find(row=>row.id===id&&row.mesh.name==='hand').box
  const center=palm.getCenter(new Vector3())
  const reach=palm.getSize(new Vector3()).length()
  const forearm=scene.rows.find(row=>row.id==='fore'+id.at(-1)&&row.mesh.name==='forearm').box
  const box=new Box3(center.clone().add(new Vector3(-.17,-.38,-.025)),
    center.clone().add(new Vector3(.17,.24,.78)))
  const obstacles=scene.rows.filter(row=>row.id!==id&&row.box.intersectsBox(box))
    .map(row=>row.box.clone().expandByScalar(-.01))
  const views=evidence(scene,[])
  const region={box,
    inside:p=>(p.z>center.z+.04||Math.hypot(p.x-center.x,p.y-center.y)<.092)&&
      (p.y<palm.max.y-.035||p.z>forearm.max.z+.035),
    blocked:p=>obstacles.some(bounds=>bounds.containsPoint(p)),
    anchor:p=>palm.distanceToPoint(p)<.022&&p.z<center.z+.11
  }
  const result=recoverPart(scene,id,views,region,1200)
  if(!result.positions)return result
  const limits=new Box3()
  for(let i=0;i<result.positions.length;i+=3)limits.expandByPoint(point.fromArray(result.positions,i))
  const [x,y,z]=limits.getSize(new Vector3())
  if(z<reach*.95||z<1.55*Math.max(x,y))return {reason:'손에 든 길쭉한 무기가 확인되지 않음'}
  const issue=motionIssue(scene,id,result,[],palm)
  if(issue)return {reason:issue}
  return {...result,id,colors:partColors(scene,id,result,[])}
}

export function findWeapon(projection,values){
  const scene=sceneFor(projection,values)
  try{
    const hands=['handR','handL'].map(id=>attempt(()=>handWeapon(scene,id)))
    const valid=hands.filter(result=>result.state==='사진 모양')
    if(valid.length===1)return valid[0]
    return {state:'없음',reason:valid.length?'양손에 후보가 있어 단일 무기를 확인하지 못함':
      hands.map(result=>result.reason).join(' / ')}
  }finally{
    releaseScene(scene)
  }
}
