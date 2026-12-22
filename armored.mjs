import assert from 'node:assert/strict'
import {armorMode,armorFit} from '../dist/armored.js'
import {forge} from '../dist/forge.js'
import {bench} from '../dist/inspect.js'
const rgba=new Uint8Array(48*48*4)
for(let j=0;j<48*48;j++)rgba.set(j%8===0?[223,65,69,255]:j%8===1?[230,172,35,255]:[47,120,171,255],j*4)
const shape={skin:{W:48,H:48,rgba,rows:Array.from({length:48},()=>[0,1])},paths:[[[0,0],[1000,0],[1000,1000],[0,1000]]]}
const cfg={head:{shape:{...shape,style:'free'}},chest:{shape:{...shape,style:'keel'}},fit:{}}
for(const type of ['long','heavy']){
 cfg.fit={type,volume:{eyeColor:'#37fa49'}}
 const before=structuredClone(cfg)
 assert.equal(armorMode(cfg,'head'),type)
 assert.equal(armorMode(cfg,'cap'),undefined)
 assert.deepEqual([...armorFit(cfg,'head',type).shape.skin.rgba.slice(16,19)],[55,250,73])
 const lab=bench(cfg,132)
 for(const a of [0,.77,1.57,3.14])assert(lab.draw(a,0,'').some(Boolean))
 lab.dispose()
 function depth(prow){
  const unit=forge({...cfg,fit:{type,volume:{prow}}})
  for(const id of ['head','chest']){
   const geo=unit.pieces[id].geometry
   assert(geo.attributes.position.array.every(Number.isFinite))
   assert(geo.attributes.uv.array.every(x=>x>=0&&x<=1))
  }
  const mesh=unit.pieces.chest.geometry
  mesh.computeBoundingBox()
  unit.dispose()
  return mesh.boundingBox.max.z
 }
 assert(depth(125)>depth(80))
 assert.deepEqual(cfg,before)
}
cfg.head.form='free'
assert.equal(armorMode(cfg,'head'),undefined)
assert.equal(armorMode(cfg,'chest'),'heavy')
console.log('Heavy and pod helmets, chest projection, overrides and original skins passed')
