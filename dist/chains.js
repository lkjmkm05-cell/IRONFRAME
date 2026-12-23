import * as T from './t.js'
import {photoMesh} from './photo-mesh.js'
import {captured} from './upload.js'
export const roots={chest:'가슴',core:'허리',belt:'골반',head:'머리'}
for(const [name,label] of Object.entries({cap:'어깨',upper:'위팔',lower:'아래팔',fist:'손',thigh:'허벅지',shin:'종아리',foot:'발'})){
 roots[name+'1']='왼쪽 '+label;roots[name+'-1']='오른쪽 '+label
}
export function descendants(nodes,id){
 const set=new Set([id])
 let last=0
 while(last!==set.size){
  last=set.size
  for(const n of nodes)if(set.has(n.parent))set.add(n.id)
 }
 return set
}
export function createLink(nodes,shape,parent='chest'){
 let i=1
 while(nodes.some(n=>n.id==='link'+i))i++
 return {id:'link'+i,name:'부품 '+i,parent,shape,size:190,x:parent==='chest'?155:0,y:0,z:parent==='chest'?-80:0,
  pivot:[.5,.08],tip:[.5,.92],axis:'z',angle:0,range:24,phase:0,motion:'sway'}
}
export function linkSize(n){
 const [, ,w,h]=n.shape.box
 return [n.size*w/Math.max(w,h),n.size*h/Math.max(w,h)]
}
const rad=Math.PI/180
export function angleFor(n,s){
 const t=s.t||0,phase=n.phase*rad
 let wave=0
 switch(n.motion){
  case 'sway':wave=Math.sin(t*2+phase)*(.4+.6*(s.pace||0));break
  case 'stride':wave=Math.cos((s.phase||0)+phase)*(s.pace||0);break
  case 'wing':wave=Math.sin(t*3+phase)*.2+.8*Math.max(s.air||0,s.dash||0);break
  case 'strike':wave=Math.sin(Math.PI*Math.max(s.slash||0,s.attack||0));break
  case 'guard':wave=s.guard||0;break
  case 'fire':wave=(s.aim||0)-.65*(s.recoil||0);break
 }
 return (n.angle+n.range*Math.max(-1,Math.min(1,wave)))*rad
}
// Geometry stays flat in the render tree for the software renderer and debris.
// The logical hierarchy is sorted once; child transforms inherit rotation only.
export function buildChains(nodes,root,pieces,anchors,detail){
 const ordered=[],built=new Map(),pending=new Set(nodes||[])
 let last=0
 while(pending.size&&last!==pending.size){
  last=pending.size
  for(const n of pending){
   if(!Object.hasOwn(roots,n.parent)&&!built.has(n.parent))continue
   pending.delete(n)
   if(!captured(n.shape)||built.has(n.id))continue
   const [w,h]=linkSize(n)
   const mesh=photoMesh('gear',0,{shape:n.shape,form:'free',detail},w,h,Math.max(8,Math.min(78,w*.36)))
   if(!mesh)continue
   const parent=built.get(n.parent)
   if(!parent&&!pieces[n.parent]&&!anchors[n.parent]){
    const a=anchors[n.parent]=new T.Group()
    a.userData={dx:0,dy:0,sy:1,length:145}
   }
   const offset=new T.Vector3(n.x,n.y,n.z)
   if(parent)offset.add(parent.tip)
   mesh.geometry.translate((.5-n.pivot[0])*w,n.pivot[1]*h,0)
   const tip=new T.Vector3((n.tip[0]-n.pivot[0])*w,(n.pivot[1]-n.tip[1])*h,0)
   mesh.name=n.id;root.add(mesh)
   const entry={mesh,tip,offset,n,base:parent?.mesh||pieces[n.parent]||anchors[n.parent]}
   built.set(n.id,entry);ordered.push(entry)
  }
 }
 const pose=state=>{
  for(const {mesh,offset,n,base} of ordered){
   mesh.position.copy(offset).applyQuaternion(base.quaternion).add(base.position)
   mesh.quaternion.copy(base.quaternion)
   const a=angleFor(n,state)
   if(n.axis==='x')mesh.rotateX(a)
   else if(n.axis==='y')mesh.rotateY(a)
   else mesh.rotateZ(a)
  }
 }
 // Transform-only edits reuse all geometry and texture atlases.
 pose.revise=next=>{
  if(!next||next.length!==ordered.length)return false
  const byId=new Map(next.map(n=>[n.id,n]))
  for(const {n} of ordered){
   const v=byId.get(n.id)
   if(!v||v.parent!==n.parent||v.shape!==n.shape||v.size!==n.size||v.pivot!==n.pivot||v.tip!==n.tip)return false
  }
  for(const item of ordered){
   const n=item.n=byId.get(item.n.id)
   item.offset.set(n.x,n.y,n.z)
   const parent=built.get(n.parent)
   if(parent)item.offset.add(parent.tip)
  }
  return true
 }
 return pose
}
