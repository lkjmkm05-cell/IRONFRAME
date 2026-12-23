import assert from 'node:assert/strict'
import {editRegion,grow,regionBounds} from '../dist/region.js'
import {detach} from '../dist/equipment.js'
import {forge} from '../dist/forge.js'
import {maskTools} from '../dist/masks.js'
const w=128,h=180,mask=new Uint8Array(w*h),data=new Uint8ClampedArray(w*h*4)
const p={w,h,mask,raw:{data},bounds:[0,0,w,h],refresh:()=>[0,0,w,h]}
const m={neck:30,floor:176,x:64}
for(let y=12;y<152;y++)for(let x=10;x<120;x++){
 const pink=x<27||y<39||x>108
 mask[y*w+x]=1
 data.set(pink?[210+y%12,35,98,255]:[50,100,190,255],4*(y*w+x))
}
// Disconnect the second matching plate.
for(let y=12;y<152;y++)mask[y*w+104]=0
const bits=new Uint8Array(mask.length)
assert(grow(p,[16,19],30,bits)>500)
assert.deepEqual(regionBounds(bits,w),[10,12,94,140])
assert(!bits[50*w+112]&&!bits[50*w+40])
const entry={p,m,regions:{lower1:bits}}
const r=editRegion(entry,'lower1',[17,120],'subtract',5)
r.move([17,139]);assert(!r.finish().lower1[130*w+17]);assert(bits[130*w+17])
const result=detach(p,m,{cap1:[0,0,100,100]},entry.regions)
assert.deepEqual(Object.keys(result.gear),['lower1'])
assert.equal(result.p.mask[50*w+40],1)
assert.equal(result.p.mask[50*w+16],0)
assert(mask[50*w+16])
assert(detach(p,m,{},{lower1:bits,cap1:bits}).overlap)
const unit=forge(structuredClone({photoOnly:true,fit:{},gear:result.gear}))
const gear=unit.root.getObjectByName('gear-lower1')
assert(gear&&!unit.pieces.lower1)
function pose(z){
 unit.update({state:{bearing:0,t:0,fall:0,hit:0,dash:0},legs:[],arms:[{k:-1,b:0,shoulder:{xyz:[0,220,0]},elbow:{xyz:[0,140,0]},wrist:{xyz:[0,0,z]}}],center:0,lean:0,mirror:1,torso:320,near:1,slash:0})
 assert(gear.visible&&gear.position.toArray().every(Number.isFinite))
 return gear.quaternion.clone()
}
assert(pose(0).angleTo(pose(160))>.4)
unit.dispose()
const nodes={},get=id=>nodes[id]??={value:'',checked:true}
globalThis.document={getElementById:get}
const cv={clientWidth:128,setPointerCapture(){}}
const ctx=new Proxy({},{get:(o,k)=>o[k]||(()=>{})})
const ui=maskTools(cv,ctx,()=>ui.sync(true),e=>e.xy,()=>entry,()=> 'basic')
ui.sync(true)
get('maskMode').value='region';get('maskMode').onchange()
get('regionAction').value='grow';get('regionMount').value='back-1';get('regionTol').value=30
ui.start({isPrimary:true,xy:[114,50]})
assert(entry.regions['back-1'][50*w+112])
get('clearGear').onclick();assert(!entry.regions['back-1'])
get('maskUndo').onclick();assert(entry.regions['back-1'])
get('maskUndo').onclick();assert(!entry.regions['back-1'])
console.log('Asymmetric region, original pixels, overlap, undo and unarmoured animated mount passed')
