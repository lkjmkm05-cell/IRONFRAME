import assert from 'node:assert/strict'
import {fitWide,isWide,overhead} from '../dist/curved.js'
import {patchParts} from '../dist/parts.js'
import {forge} from '../dist/forge.js'
import {animate} from '../dist/rig.js'
import {Motion} from '../dist/motion.js'
import {raster} from '../dist/solid-view.js'
function silhouette(w,h,inside){
 const data=new Uint8ClampedArray(w*h*4).fill(200)
 const mask=Uint8Array.from({length:w*h},(_,i)=>+inside(i%w,Math.floor(i/w)))
 return {p:{w,h,mask,bounds:[0,0,w,h],raw:{width:w,height:h,data}}}
}
const front=silhouette(288,200,(x,y)=>y<65||Math.abs(x-144)<74)
assert(isWide(front.p))
assert(!isWide(silhouette(100,200,()=>true).p))
const top=silhouette(288,100,(x,y)=>x<95?y<22:x>195?y>48:true)
const plan=overhead(top.p)
assert(plan[1].depth<plan[-1].depth&&plan[1].sweep<plan[-1].sweep)
assert.throws(()=>overhead(silhouette(90,90,()=>false).p))
const {views,fit}=fitWide({0:front,4:front,2:front})
assert(views[4].some(o=>o.name==='cap'))
const cfg=patchParts({fit:{...fit,plan}},views,{series:'iris',w:100,h:100},0)
const rig=forge(structuredClone(cfg))
for(const id of ['skirt1','skirt-1','cap1','cap-1','pack','head','shin1','foot1']){
 const mesh=rig.pieces[id]
 assert(mesh.geometry.attributes.position.array.every(Number.isFinite))
 assert(mesh.geometry.attributes.uv.array.every(n=>n>=0&&n<=1))
}
const paint=raster(rig.root,120)
const model=()=>{};model.fit=()=>cfg.fit
for(let index=0;index<8;index++){
 const bearing=index*Math.PI/4,m=new Motion(bearing)
 const feet=[-1,1].map(k=>({k,lift:0,side:k*115,forward:0,px:0,py:0}))
 for(const action of [{},{pace:1},{kick:.5},{slash:.5},{guard:1},{dash:1}]){
  animate(new Proxy({},{get:()=>()=>{}}),model,1168,{...m.pose(),feet,index,bearing,t:0,aim:0,recoil:0,...action,solid:rig.update})
  rig.root.updateMatrixWorld(true)
  for(const o of rig.root.children)assert(o.matrixWorld.elements.every(Number.isFinite),o.name)
 }
 assert(paint(1800).some(v=>v))
}
rig.dispose()
cfg.cap1.form='basic'
const changed=forge(cfg)
assert(changed.pieces.cap1.geometry.attributes.position.count!==changed.pieces['cap-1'].geometry.attributes.position.count)
changed.dispose()
console.log('Top measurement, curved armour, 8 bearings, joint motion and manual correction passed')
