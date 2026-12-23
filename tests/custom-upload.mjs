import assert from 'node:assert/strict'
import {workshop} from '../dist/workshop.js'
import {forge} from '../dist/forge.js'
import {Motion} from '../dist/motion.js'
import {animate} from '../dist/rig.js'
import {adapt,detect,roof} from '../dist/adaptive.js'
import {outboard} from '../dist/equipment.js'
const nodes={},node=()=>({value:'',classList:{toggle(){}},style:{},insertBefore(){},children:[],dataset:{},options:[],firstElementChild:{},lastElementChild:{replaceChildren(){},append(){}},nextElementSibling:{},firstChild:{},scrollIntoView(){},showModal(){this.open=true},close(){this.open=false;this.onclose()},append(x){this.children.push(x)},replaceChildren(...a){this.children=a;this.options=a},querySelector(){return {}},querySelectorAll(){return []},add(o){this.options.push(o)},setAttribute(){},addEventListener(){},getContext(){return new Proxy({getImageData(){return {data:data.slice(),width:W,height:H}}},{get:(o,k)=>o[k]||(()=>{})})}})
const get=id=>nodes[id]??=node()
globalThis.document={getElementById:get,createElement:node,querySelectorAll:()=>[]}
globalThis.Option=class{}
globalThis.confirm=()=>true
get('piece').value='head'
const db=new Map(),storage=async(v,k)=>v?db.set(k,structuredClone(v)):structuredClone(db.get(k))
const app=workshop({storage,activate(){}})
import {autoBuild} from '../dist/autobuild.js'
import {solidView} from '../dist/solid-view.js'
const W=240,H=400,data=new Uint8ClampedArray(W*H*4)
globalThis.Image=class {width=W;height=H;async decode(){}}
globalThis.ImageData=class {constructor(data){this.data=data}}
function box(x,y,w,h,rgb){
 for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)data.set([...rgb,255],4*(j*W+i))
}
get('scanMode').value='all'
get('scanInput').files=[new Blob()]
autoBuild(()=>null,app.reconstruct)
async function upload(i){
 get('scanViews').children[i].onclick()
 await get('scanInput').onchange()
 assert(get('scanViews').children[i].textContent.includes('✓'),get('scanInfo').textContent)
}
for(const [kind,offset] of [['auto',0],['long',8],['heavy',-6]]){
 get('armorType').value=kind
 get('openScan').onclick()
 data.fill(0)
 const ink=[245,49+offset,146]
 box(95-offset,18,50+2*offset,55,[64,31,39])
 box(100,36,40,8,ink)
 box(114,28,8,26,ink)
 box(76,72,88,65,[90,40,185])
 box(81,89,80,18,[35,231,80])
 box(89,137,62,42,[60,80,105])
 for(const x of [40,165])box(x,70,36,137,[111,30,96])
 for(const x of [71,126])box(x,170,43,210,[93,120,140])
 if(kind==='auto')box(37,128,14,52,[22,245,190])
 await upload(0)
 if(kind==='auto'){
  const g=get('guide')
  g.getBoundingClientRect=()=>({width:W,height:H,left:0,top:0})
  get('maskMode').value='region';get('maskMode').onchange()
  get('regionMount').value='lower1';get('regionAction').value='grow';get('regionTol').value=30
  g.onpointerdown({clientX:44,clientY:144,isPrimary:true})
  assert.equal(get('regionSummary').textContent,'왼팔')
 }
 get('checkCrops').onclick()
 assert.equal(get('cropList').children.length,19)
 const select=key=>get('cropList').children.find(o=>o.dataset.crop===key).onclick()
 select('head')
 assert.equal(get('maskMode').value,'trace-head')
 if(kind==='heavy'){
  const g=get('guide')
  g.getBoundingClientRect=()=>({width:W,height:H,left:0,top:0})
  for(const [clientX,clientY] of [[90,18],[150,18],[148,60],[120,72],[94,61]])g.onpointerdown({clientX,clientY,isPrimary:true})
 }
 data.fill(0);box(10,120,220,90,[35,66,99]);box(96,100,48,140,[70,90,120])
 await upload(8)
 get('assembleNow').onclick()
 assert(!get('autoBuild').open,get('scanInfo').textContent)
 await get('storeArmor').onclick()
 const saved=db.get('armor-v1').config
 saved.head.form='long';saved.chest.form='heavy'
 await get('readArmor').onclick()
 assert(get('partForm').hidden)
 const cfg=app.solid()
 const u=forge(cfg)
 if(kind==='auto'){
  assert.deepEqual(Object.keys(cfg.gear),['lower1'])
  assert.deepEqual([...cfg.gear.lower1.shape.skin.rgba.slice(0,3)],[22,245,190])
  assert(u.root.getObjectByName('gear-lower1'))
 }
 assert.equal(cfg.photoOnly,true)
 const asymmetric=forge({...cfg,upper1:undefined})
 assert(!asymmetric.pieces.upper1)
 assert(asymmetric.pieces["upper-1"])
 asymmetric.dispose()
 for(const obj of Object.values(u.pieces))assert(obj.material.map,obj.name)
 for(const name of ['head','chest']){
  const s=cfg[name].shape.skin,map=u.pieces[name].material.map.image
  assert(map.width>=s.W&&s.W>8)
  for(let y=0;y<s.H;y++)assert.deepEqual(map.data.slice(4*y*map.width,4*(y*map.width+s.W)),s.rgba.slice(4*y*s.W,4*(y+1)*s.W))
 }
 const pixels=cfg.head.shape.skin.rgba
 assert(pixels.some((r,i)=>i%4===0&&r===ink[0]&&pixels[i+1]===ink[1]&&pixels[i+2]===ink[2]))
 u.dispose()
 const feet=[-1,1].map(k=>({k,lift:0,side:k*105,forward:0,px:0,py:0}))
 const model=()=>{};model.fit=()=>cfg.fit
 let calls=0
 const draw=solidView({clearDepth(){},render(scene){
  if(kind==='auto')assert(scene.getObjectByName('gear-lower1').visible)
  const mesh=scene.getObjectByName('head')
  assert.equal(mesh.material.map.image.data[0],pixels[0])
  calls++
 }},false)
 const g={save(){},scale(){},restore(){},translate(){},rotate(){},getTransform:()=>({a:1,e:200,f:380}),canvas:{width:400,height:600}}
 for(const playing of [false,true])animate(g,model,1168,{...new Motion(0).pose(),feet,index:0,bearing:0,t:0,aim:0,recoil:0,slash:playing?.5:0,solid:pose=>draw(cfg,pose,g,1,1168,playing)})
 assert.equal(calls,2)
}
console.log('Novel patterned uploads survive crop review, storage, legacy presets and battle')
import {portraitCut,renderPortrait} from '../dist/portrait-ui.js'
const part=portraitCut({w:W,h:H,raw:{data},mask:Uint8Array.from({length:W*H},(_,i)=>+(data[i*4+3]>0))},[[98,113],[131,120],[123,145],[106,134]],'head')
assert.equal(part.shape.style,'source')
assert(!part.shape.skin.template)
assert(renderPortrait([part],.5,128).some(Boolean))
get('garageSlot').value='1'
const prior=db.get('armor-v1')
const source=prior.config.head.shape
prior.config.gear={lower1:{shape:source,size:130,angle:8,lift:0}}
await get('readArmor').onclick()
get('chainGear').value='lower1';get('chainMove').onclick()
assert.equal(app.solid().links.length,1)
assert(!app.solid().gear.lower1)
get('chainCopy').onclick()
get('chainParent').onchange({target:{value:'link1'}})
assert.equal(app.solid().links[1].parent,'link1')
get('chainPart').onchange({target:{value:'link1'}})
get('chainParent').onchange({target:{value:'link2'}})
assert.equal(app.solid().links[0].parent,'lower1')
get('chainMotion').onchange({target:{value:'strike'}})
get('chainTip').onclick()
const map=get('chainMap')
map.setPointerCapture=()=>{}
map.getBoundingClientRect=()=>({left:0,top:0,width:560,height:350})
const event={pointerId:1,isPrimary:true,clientX:280,clientY:175}
map.onpointerdown(event);map.onpointerup(event)
assert.deepEqual(app.solid().links[0].tip,[.5,.5])
await get('storeArmor').onclick()
get('chainRemove').onclick();assert.equal(app.solid().links.length,0)
get('undoArmor').onclick();assert.equal(app.solid().links.length,2)
await get('readArmor').onclick()
assert.deepEqual(app.solid().links[0].tip,[.5,.5])
assert.equal(app.solid().links[0].motion,'strike')
const assembled=forge(app.solid())
assert(assembled.root.getObjectByName('link2'));assembled.dispose()
console.log('Gear conversion, reparenting, pivot map, undo and garage reload passed')
assert.equal(app.solid().fit.multi,true)
get('multiFit').checked=false
get('multiFit').onchange()
assert.equal(app.solid().fit.multi,false)
await get('storeArmor').onclick()
get('multiFit').checked=true
get('multiFit').onchange()
await get('readArmor').onclick()
assert.equal(get('multiFit').checked,false)
get('fitReset').onclick()
assert.equal(app.solid().fit.multi,true)
