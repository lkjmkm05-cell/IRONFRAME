import {Vector3 as V} from '../../t.js'
import {modes,pose,sides} from './motion.js'
import {boundaries} from './partition.js'
import {prepareContacts} from './contacts.js'

// Maximum relative change in edge length. The three edges
// of each source triangle are checked. Joint fillers are display aids only.
export function stretch(parts,matrices) {
  let max=0
  for(const {position:p,id} of parts){
    const m=matrices[id].elements
    for(let i=0;i<p.length;i+=3){
      const j=i%9===6?i-6:i+3
      const x=p[i]-p[j],y=p[i+1]-p[j+1],z=p[i+2]-p[j+2]
      const u=m[0]*x+m[4]*y+m[8]*z,v=m[1]*x+m[5]*y+m[9]*z,w=m[2]*x+m[6]*y+m[10]*z
      const l=x*x+y*y+z*z
      if(l>1e-16)max=Math.max(max,Math.abs(Math.sqrt((u*u+v*v+w*w)/l)-1))
    }
  }
  return max
}
export function gap(seams,matrices) {
  let length=-1,result
  const u=new V(),v=new V()
  for(const {a,b,points} of seams){
    for(const p of points){
      u.fromArray(p).applyMatrix4(matrices[a])
      v.fromArray(p).applyMatrix4(matrices[b])
      const d=u.distanceTo(v)
      if(d>length){length=d;result={a,b,p,length}}
    }
  }
  return result
}
function sole(parts,side) {
  const p=parts.find(q=>q.id==='foot'+side).position
  let index=0
  for(let i=3;i<p.length;i+=3)if(p[i+1]<p[index+1])index=i
  return new V().fromArray(p,index)
}
export function inspect(parts,rig,samples=64) {
  const seams=boundaries(parts)
  const connected=new Set(seams.map(s=>s.a+'|'+s.b))
  const contacts=prepareContacts(parts)
  const solePoints=Object.fromEntries(sides.map(s=>[s,sole(parts,s)]))
  const data={}
  for(const mode in modes){
    const frames=[],prev={},anchor={}
    for(let i=0;i<samples;i++){
      const {matrices,feet,advance}=pose(rig,mode,i/samples)
      const transforms=Object.fromEntries(Object.entries(matrices).map(([k,v])=>[k,v.elements]))
      const collision=contacts(transforms).map(hit=>({...hit,adjacent:connected.has(hit.a+'|'+hit.b)}))
      const supports={}
      for(const side of sides){
        if(!feet[side].planted){prev[side]=null;continue}
        const p=solePoints[side].clone().applyMatrix4(matrices['foot'+side])
        p.z+=advance
        if(!prev[side])anchor[side]=p.clone()
        const a=anchor[side]
        supports[side]={slip:Math.hypot(p.x-a.x,p.z-a.z),height:p.y-rig.ground}
        prev[side]=p
      }
      frames.push({collision,gap:gap(seams,matrices),stretch:stretch(parts,matrices),supports})
    }
    data[mode]=frames
  }
  return data
}
