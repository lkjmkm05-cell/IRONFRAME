import assert from 'node:assert/strict'
import {assemble,animate} from '../dist/rig.js'
import {irisParts} from '../dist/iris.js'
import {Motion} from '../dist/motion.js'
let draws=0,depth=0,bytes=0
const ctx=new Proxy({
 save(){depth++},restore(){depth--;assert.ok(depth>=0)},
 createLinearGradient(){return {addColorStop(){}}},
 drawImage(c,x,y){assert.ok(c.width>0&&c.height>0);draws++}
},{get:(o,k)=>o[k]||((...a)=>assert.ok(a.every(Number.isFinite),String(k)))})
globalThis.document={createElement(){return {getContext(){bytes+=this.width*this.height*4;return ctx}}}}
const rig=assemble(null,irisParts),cache=new Set()
for(let i=0;i<8;i++){
 const bearing=i*Math.PI/4,m=new Motion(bearing),p={preview:true,x:0,z:0}
 cache.add(rig(i).parts)
 for(let j=0;j<90;j++){
  if(j===30)m.act('kick')
  m.update(p,1/60,{heading:bearing,speed:j<30?7:0})
  const feet=m.feet.map(f=>({k:f.k,side:f.k*94,forward:0,lift:f.lift*200,px:f.k*94,py:0}))
  draws=0
  animate(ctx,rig,400,{...m.pose(),feet,bearing,index:i,t:j/60,aim:0,recoil:0,back:false})
  assert.equal(depth,0);assert.equal(draws,21)
 }
}
assert.equal(cache.size,5)
console.log('720 frames, raw sprite bytes',bytes)
