import assert from 'node:assert/strict'
import {fixture} from './fixture.js'
import {forge} from '../dist/forge.js'
import {animate} from '../dist/rig.js'
import {Motion} from '../dist/motion.js'
import {Vector3,Box3} from '../dist/t.js'
import {capture} from '../dist/audit.js'
const cfg=fixture()
const baseline=await capture(cfg)
cfg.fit.join=0
assert.deepEqual(await capture(cfg),baseline)
function box(o){
 const b=new Box3(),geo=o.geometry,p=geo.attributes.position
 for(let i=geo.userData.shellStart;i<p.count;i++)b.expandByPoint(new Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld))
 return b
}
function check(cfg,wide){
 const {fit}=cfg,unit=forge(cfg)
 const {chest,belt,core,cap1}=unit.pieces
 const g={save(){},scale(){},translate(){},rotate(){},restore(){}}
 const feet=[-1,1].map(k=>({k,side:k*110,lift:0,forward:0,px:0,py:0}))
 for(let i=0;i<8;i++)for(const action of [{},{pace:1},{attack:.56},{guard:1},{aim:1},{dash:.85}]){
  const bearing=i*Math.PI/4
  animate(g,{fit:()=>fit},1168,{...new Motion(bearing).pose(),feet,index:i,bearing,t:0,aim:0,recoil:0,...action,solid:pose=>{
   unit.update(pose)
   for(const a of pose.arms){
    const k=-a.k*pose.mirror,j=unit.root.getObjectByName('socket'+k)
    const end=new Vector3().fromArray(a.shoulder.xyz).sub(j.position).applyQuaternion(j.quaternion.clone().invert())
    assert(Math.abs(end.x-j.scale.x/2+4)<1e-5)
    assert(Math.hypot(end.y,end.z)<1e-5)
   }
  }})
  unit.root.updateMatrixWorld(true)
  for(const o of unit.root.children)assert(o.matrixWorld.elements.every(Number.isFinite))
  if(!i&&!Object.keys(action).length){
   const a=box(chest),b=box(belt),c=box(core)
   assert(c.max.y>a.min.y&&c.min.y<b.max.y)
   assert(a.min.y-b.max.y>fit.torso*.17)
   if(wide)assert(cap1.position.x>-fit.span)
  }
 }
 unit.dispose()
}
for(const torso of [290,355,420]){
 cfg.fit={...cfg.fit,torso,leg:890-torso,join:100,span:207}
 cfg.chest.shape.sourceSize=[195,146]
 check(cfg,true)
 cfg.fit.span=120
 cfg.chest.shape.sourceSize=[300,236]
 check(cfg,false)
}
Object.assign(cfg.cap1.shape,{autoFit:[1,1],relativeHeight:.176,padY:14})
const torso=forge(cfg)
assert(torso.pieces.cap1.scale.y>torso.pieces['cap-1'].scale.y)
torso.dispose()
cfg.cap1.series='off'
const partial=forge(cfg)
assert(!partial.root.getObjectByName('socket1'))
assert(partial.root.getObjectByName('socket-1'))
partial.dispose()
console.log('Shoulder sockets, seam overlap, asymmetric height and saved build parity passed')
