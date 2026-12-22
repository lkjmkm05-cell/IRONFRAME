import assert from 'node:assert/strict'
import {forge,dimensions} from '../dist/forge.js'
import {raster} from '../dist/solid-view.js'
import {animate} from '../dist/rig.js'
import {Motion} from '../dist/motion.js'
import {Box3} from '../dist/t.js'
const depth=r=>dimensions({views:{2:{autoFit:[r]}}},110,160,120)[2]
assert(depth(.5)<depth(1))
const cfg={fit:{leg:530,torso:360,arm:145,span:150},'blade1':{series:'off'}}
const unit=forge(cfg),paint=raster(unit.root,160)
assert(!unit.pieces.blade1)
const model=()=>assert.fail('2D drawing requested')
model.fit=()=>cfg.fit
const g=new Proxy({},{get:()=>()=>{}})
const frames=[]
for(let index=0;index<8;index++){
 const bearing=index*Math.PI/4,m=new Motion(bearing)
 const feet=[-1,1].map(k=>({k,lift:0,side:k*115,forward:0,px:0,py:0}))
 for(const action of [{},{pace:1},{aim:1,recoil:1},{kick:.5},{attack:.5},{slash:.48},{dash:1},{guard:1},{fall:1},{debris:.7}]){
  animate(g,model,1168,{...m.pose(),feet,index,bearing,t:0,aim:0,recoil:0,...action,solid:unit.update})
  unit.root.updateMatrixWorld(true)
  for(const o of unit.root.children)assert(o.matrixWorld.elements.every(Number.isFinite),o.name)
  if(!Object.keys(action).length){
   const bounds=name=>new Box3().setFromObject(unit.pieces[name],true)
   assert(bounds('cap1').max.y<bounds('head').min.y)
   const bytes=paint()
   assert(bytes.some(x=>x===255))
   frames.push(bytes.slice())
  }
 }
}
assert.notDeepEqual(frames[0],frames[2])
unit.dispose()
console.log('3D poses, profile clearance and depth passed')
