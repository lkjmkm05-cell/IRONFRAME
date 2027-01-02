import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {recover,stroke,boxOf} from '../dist/recovery.js'
import {detach,proposals} from '../dist/equipment.js'
import {maskTools} from '../dist/masks.js'
const html=readFileSync(new URL('../dist/v2/auto/index.html',import.meta.url),'utf8')
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1])
assert.equal(new Set(ids).size,ids.length)
const w=140,h=180,mask=new Uint8Array(w*h),data=new Uint8ClampedArray(w*h*4).fill(230)
const p={w,h,mask,raw:{data},bounds:[0,0,w,h],refresh(){return this.bounds}}
const fill=(x,y,W,H,v)=>{for(let j=y;j<y+H;j++)mask.fill(v,j*w+x,j*w+x+W)}
fill(38,38,65,110,1);fill(42,45,34,43,0)
assert.equal(recover(p),34*43)
assert.equal(mask[55*w+53],1);assert.equal(mask[44*w+11],0)
const saved=mask.slice(),s=stroke(p,4,0)
s.move(41,66);s.move(85,66)
assert.equal(mask[66*w+70],0)
s.finish()();assert.deepEqual(mask,saved)
assert.deepEqual(boxOf([171,31],[-2,4],p),[0,4,w,27])
fill(5,3,16,109,1);fill(117,4,15,100,1)
const m={neck:53,floor:180,x:70,span:31}
const boxes=proposals(p,m,'long')
assert.equal(Object.keys(boxes).length,2)
const split=detach(p,m,boxes)
assert.deepEqual(split.failed,[])
assert.equal(mask[10*w+10],1);assert.equal(split.p.mask[10*w+10],0)
assert.equal(split.p.mask[104*w+68],1)
const entry={p,m},nodes={}
const get=id=>nodes[id]??={value:'',checked:true}
globalThis.document={getElementById:get}
const cv={clientWidth:140,setPointerCapture(){}}
const g=new Proxy({},{get:(o,k)=>o[k]||(()=>{})})
const tool=maskTools(cv,g,()=>tool.sync(true),e=>e.xy,()=>entry,()=> 'long')
tool.sync(true)
function drag(key,a,b){
 get('maskMode').value=key;get('maskMode').onchange()
 const e={isPrimary:true,pointerId:1,xy:a}
 tool.start(e);e.xy=b;tool.move(e);tool.end(e)
}
drag('cap1',[3,1],[28,117])
assert.deepEqual(entry.boxes.cap1,[3,1,25,116])
get('clearGear').onclick();assert.equal(entry.boxes.cap1,null)
get('maskUndo').onclick();assert.deepEqual(entry.boxes.cap1,[3,1,25,116])
drag('erase',[45,45],[89,45])
assert.equal(mask[45*w+71],0)
get('maskUndo').onclick();assert.equal(mask[45*w+71],1)
console.log('Unique controls, enclosed white armour, continuous strokes, independent gear and undo passed')
for(const xy of [[41,24],[68,29],[52,44]])drag('trace-head',xy,xy)
assert.equal(entry.cuts.head.length,3)
get('clearGear').onclick()
assert.equal(entry.cuts.head,null)
get('maskUndo').onclick()
assert.equal(entry.cuts.head.length,3)
get('maskUndo').onclick()
assert.equal(entry.cuts.head.length,2)
