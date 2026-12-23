import assert from 'node:assert/strict'
import {atSection,shoulderSections,thickness} from '../dist/articulation.js'
import {jointBench} from '../dist/joints.js'
import {animate} from '../dist/rig.js'
import {Motion} from '../dist/motion.js'
const p={w:200,bounds:[0,0,200,100],mask:Uint8Array.from({length:20000},(_,i)=>Number(i/200<10+Math.min(70,i%200)))}
const a=shoulderSections(p,false),b=shoulderSections(p,true)
assert.deepEqual(a[1],b[-1])
assert(a[1][0]>a[1][12])
assert.equal(atSection(null,.5),1)
const skin={W:22,H:50,rows:Array.from({length:50},(_,i)=>[0,i<14?.35:.83])}
const sections=thickness({2:skin})
assert(sections[1]<sections[10])
const feet=[-1,1].map(k=>({k,lift:0,side:k*105,forward:0,px:0,py:0}))
const dist=(a,b)=>Math.hypot(...a.xyz.map((x,i)=>x-b.xyz[i]))
const ctx=new Proxy({},{get:()=>()=>{}})
for(const leg of [450,620])for(const knee of [.32,.5,.68]){
 const model=()=>{}
 model.fit=()=>({leg,knee,clearance:150})
 for(let i=1;i<100;i++){
  animate(ctx,model,1168,{...new Motion(1).pose(),feet,index:1,bearing:1,t:0,aim:0,recoil:0,kick:i/100,solid:({legs})=>{
   const l=legs.find(o=>o.k===1)
   assert(Math.abs(dist(l.hip,l.knee)-leg*knee)<.01)
   assert(Math.abs(dist(l.ankle,l.knee)-leg*(1-knee))<.01)
  }})
 }
}
const cfg={fit:{clearance:92}},lab=jointBench(cfg,128)
for(const mode of ['guard','aim','kick','attack','slash']){
 const first=lab.draw(mode,0,.8,100).slice()
 assert(first.some(Boolean))
 const pixels=lab.draw(mode,.5,.8,100)
 assert(!first.every((v,i)=>v===pixels[i]))
}
const guard=lab.draw('guard',1,.5,0).slice()
assert.notDeepEqual(guard,lab.draw('guard',1,.5,150))
assert.equal(cfg.fit.clearance,92)
lab.dispose()
console.log('Section orientation, 594 kick poses and joint preview passed')
