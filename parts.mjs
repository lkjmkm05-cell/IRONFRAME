import assert from 'node:assert/strict'
import {accepts,patchParts,singlePart,groups,labels} from '../dist/parts.js'
import {autoBuild} from '../dist/autobuild.js'
import {locate,extract} from '../dist/reconstruct.js'
const w=360,h=400,mask=new Uint8Array(w*h),raw={data:new Uint8ClampedArray(w*h*4).fill(230)}
function rect(x,y,a,b){for(let j=y;j<y+b;j++)mask.fill(1,j*w+x,j*w+x+a)}
rect(160,25,40,55);rect(136,80,88,120)
for(const x of [101,229])rect(x,81,30,148)
rect(133,200,38,184);rect(190,200,38,151)
const p={mask,w,h,raw,bounds:[101,25,158,359]}
const arm=new Set(groups.팔)
for(const i of [1,3,5,7]){
 const m=locate(p,i)
 assert.deepEqual(m.soles,[384,351])
 assert.equal(extract(p,m).filter(o=>o.name==='foot').length,2)
 const list=extract(p,m,(name,k)=>accepts(name,k,arm,1))
 assert(list.some(o=>o.name==='cap'))
 assert(list.every(o=>arm.has(o.name)&&o.k===1))
}
const original={fit:{span:160},cap1:{w:83,shape:{old:true},views:{2:'side'}},'cap-1':{w:120},head:{color:'blue'}}
const next=patchParts(original,{1:[{name:'cap',k:0,shape:'new'}]}, {},1)
assert.deepEqual(next.cap1.views,{1:'new',2:'side'})
assert.deepEqual(original.cap1.views,{2:'side'})
assert.equal(next.cap1.w,83)
for(const id of ['fit','cap-1','head'])assert.equal(next[id],original[id])
const tiny={mask:new Uint8Array(400).fill(1),w:20,h:20,raw,bounds:[0,0,20,20]}
for(const name of Object.keys(labels))assert.equal(singlePart(tiny,name,0,7)[0].name,name)
const ctx=new Proxy({},{get:()=>()=>{}})
const element=()=>({children:[],dataset:{},firstChild:{},append(b){this.children.push(b)},add(){},setAttribute(){},showModal(){this.open=true},close(){this.onclose()},getContext:()=>ctx})
const ui={},get=id=>ui[id]??=element()
globalThis.document={getElementById:get,createElement:element}
globalThis.Option=class{}
let result
get('scanMode').value='all';get('scanSide').value='0'
autoBuild(()=>p,(...args)=>{result=args})
ui.openScan.onclick()
assert.equal(ui.scanViews.children.length,9)
ui.scanViews.children[7].onclick()
ui.useSlot.onclick()
assert(ui.assembleNow.disabled)
ui.scanMode.value='parts';ui.scanMode.onchange()
assert.equal(ui.scanViews.children.filter(b=>!b.hidden).length,8)
ui.partList.children[1].onclick()
assert(!ui.assembleNow.disabled)
ui.assembleNow.onclick()
assert.equal(result[2].index,7)
assert.deepEqual(result[0][7].map(o=>o.name),['chest'])
console.log('OK · independent part selection, close-ups, diagonal feet, 9 full and 8 partial tabs and non-front updates')
