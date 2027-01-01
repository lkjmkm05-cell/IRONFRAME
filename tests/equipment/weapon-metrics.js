import {Vector3,BufferGeometry,Float32BufferAttribute} from '../../dist/t.js'
import {silhouette} from '../../dist/v2/auto9/check.js'
import {anchor,mountTransform,settings,slash} from '../../dist/v2/equipment/mount.js'
import {pose} from '../../dist/v2/artic/motion.js'

export function shapeMetrics(mesh,mask,w,h){
  const {indices,position,box}=mesh,edges=new Map(),len=Math.max(box.w,box.h)
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(position,3))
  geo.setIndex(Array.from(indices))
  const m=[2*len/w,0,0,0,0,2*len/h,0,0,0,0,0,0,(2*box.left+box.w)/w-1,1-(2*box.top+box.h)/h,0,1]
  const pixels=silhouette(geo,{width:w,height:h,matrix:m})
  geo.dispose()
  let union=0,intersection=0
  for(let i=0;i<mask.length;i++){union+=pixels[i]|mask[i];intersection+=pixels[i]&mask[i]}
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
    const a=indices[i+j],b=indices[i+(j+1)%3],key=Math.min(a,b)+','+Math.max(a,b)
    const hits=edges.get(key)??[0,0]
    hits[+(a<b)]++;edges.set(key,hits)
  }
  return {iou:intersection/union,closed:[...edges.values()].every(([a,b])=>a===1&&b===1),faces:indices.length/3,holes:mesh.holes}
}
export function tracking(rig,item,chest){
  const id=item.type==='shield'?'foreL':'handR',b=item.mesh.box,len=Math.max(b.w,b.h)
  const adjust=item.adjust??settings(item.type),transform=mountTransform({...item,adjust},rig,id)
  const grip=new Vector3((adjust.u-.5)*b.w/len,(.5-adjust.v)*b.h/len,0)
  let error=0,floor=0,torso=0
  for(const mode of ['idle','walk','punch','kick','slash'])for(let i=0;i<64;i++){
    const t=i/64,m=pose(rig,mode==='slash'?'punch':mode,t).matrices
    if(mode==='slash')slash(rig,t,m)
    const world=m[id].clone().multiply(transform)
    error=Math.max(error,grip.clone().applyMatrix4(world).distanceTo(anchor({...item,adjust},rig,id).applyMatrix4(m[id])))
    const inverse=m.chest.clone().invert()
    const p=new Vector3()
    for(let k=0;k<item.mesh.position.length;k+=3){
      p.fromArray(item.mesh.position,k).applyMatrix4(world)
      floor=Math.max(floor,rig.ground-p.y)
      p.applyMatrix4(inverse)
      torso=Math.max(torso,Math.min(...['x','y','z'].flatMap(a=>[p[a]-chest.min[a],chest.max[a]-p[a]])))
    }
  }
  return {grip:error/rig.height,floor:floor/rig.height,chestBox:torso/rig.height}
}
