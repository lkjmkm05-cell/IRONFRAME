import assert from 'node:assert/strict'
import {workshop} from '../dist/workshop.js'
import {forge} from '../dist/forge.js'
import {Motion} from '../dist/motion.js'
import {animate} from '../dist/rig.js'
import {adapt,detect,roof} from '../dist/adaptive.js'
import {outboard} from '../dist/equipment.js'
const nodes={},node=()=>({value:'',classList:{toggle(){}},style:{},insertBefore(){},children:[],dataset:{},options:[],firstElementChild:{},lastElementChild:{replaceChildren(){},append(){}},nextElementSibling:{},append(){},replaceChildren(...a){this.options=a},querySelector(){return {}},querySelectorAll(){return []},add(o){this.options.push(o)},setAttribute(){},addEventListener(){},getContext(){return {}}})
const get=id=>nodes[id]??=node()
globalThis.document={getElementById:get,createElement:node,querySelectorAll:()=>[]}
globalThis.Option=class{}
globalThis.confirm=()=>true
get('piece').value='head'
const db=new Map(),storage=async(v,k)=>v?db.set(k,structuredClone(v)):structuredClone(db.get(k))
const app=workshop({storage,activate(){}})
const data=new Uint8ClampedArray(200*240*4).fill(255)
const mask=Uint8Array.from({length:48000},(_,i)=>+(i%200<28&&i/200<140||Math.abs(i%200-100)<40))
const p={mask,w:200,h:240,bounds:[0,0,200,240],raw:{data}}
data[0]=33
const top=roof(p,true)
assert.equal(top.rgba.at(-4),33)
const gear=outboard(p,{x:100,neck:55,span:48,floor:240},'long')
assert.deepEqual(Object.keys(gear),['cap1'])
const shape=gear.cap1.shape
const views={0:['head','chest','lower','cap'].map(name=>({name,k:name==='lower'||name==='cap'?1:0,shape:{...shape}}))}
const fit=adapt(views,{torso:360,arm:145,leg:530,span:150,elbow:.49,knee:.52},'round',p)
fit.volume={skull:111,ridge:124,antenna:123,lensOffset:-20,lensSize:98,pipes:false,eyeColor:'#b2f644'};fit.plan={roof:top,body:1,1:{depth:1,span:1},'-1':{depth:1,span:1}}
app.reconstruct(views,fit,{full:true,gear,issues:[]})
get('fit-elbow').value='55';get('fit-elbow').oninput()
get('fit-projection').value='132';get('fit-projection').oninput()
await get('storeArmor').onclick()
assert(db.has('armor-v1'))
get('garageSlot').value='2';get('gearMount').value='cap1';get('gearRemove').onclick()
await get('storeArmor').onclick()
assert(!app.solid().gear.cap1)
get('garageSlot').value='1';await get('readArmor').onclick()
assert.equal(app.fit().elbow,.55)
assert.equal(app.fit().projection,132)
assert.deepEqual(app.fit().volume,{skull:111,ridge:124,antenna:123,lensOffset:-20,lensSize:98,pipes:false,eyeColor:'#b2f644'})
assert(app.solid().gear.cap1)
for(const mode of ['round','orb','keel','free']){
 const cfg=structuredClone(app.solid());cfg.chest.form=mode
 const unit=forge(cfg)
 const model=()=>assert.fail();model.fit=()=>cfg.fit
 const g=new Proxy({},{get:()=>()=>{}})
 for(let index=0;index<8;index++){
  const bearing=index*Math.PI/4,m=new Motion(bearing)
  const feet=[-1,1].map(k=>({k,lift:0,side:k*115,forward:0,px:0,py:0}))
  animate(g,model,1168,{...m.pose(),feet,index,bearing,t:0,aim:0,recoil:0,slash:.51,solid:unit.update})
  unit.root.updateMatrixWorld(true)
  for(const o of unit.root.children){
   assert(o.matrixWorld.elements.every(Number.isFinite),o.name)
   for(const a of Object.values(o.geometry.attributes))assert(a.array.every(Number.isFinite),o.name)
  }
 }
 unit.dispose()
}
console.log('Independent mounts, 8 angles, roof, custom profiles and two storage slots passed')
get('gearAnchor').onchange({target:{value:'back'}})
get('depthGear').oninput({target:{value:'-32'}})
await get('storeArmor').onclick()
get('gearRemove').onclick()
await get('readArmor').onclick()
assert.equal(app.solid().gear.cap1.anchor,'back')
assert.equal(app.solid().gear.cap1.depth,-32)
