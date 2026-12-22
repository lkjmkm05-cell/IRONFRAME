import {auditPanel} from '../dist/audit.js'
import {fixture} from './fixture.js'
import assert from 'node:assert/strict'
function element(){return {children:[],replaceChildren(){this.children=[]},append(...a){this.children.push(...a)},addEventListener(n,cb){this[n]=cb},getContext(){return {putImageData(image){assert.equal(image.data.length,224**2*4)}}}}}
globalThis.document={createElement:element}
globalThis.ImageData=class{constructor(data){this.data=data}}
globalThis.requestAnimationFrame=f=>f()
const db=new Map(),nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)}
const cfg=fixture()
let id='1'
const reset=auditPanel($,async (v,k)=>v?db.set(k,structuredClone(v)):db.get(k),()=>cfg,()=>id)
reset()
await $('auditSave').onclick()
assert.equal(db.get('turntable-v1-1').frames.length,8)
await $('auditCompare').onclick()
assert.equal($('auditGrid').children.length,16)
assert.match($('auditGrid').children[0].textContent,/0\.0%/)
cfg.fit.span=195
reset()
await $('auditCompare').onclick()
assert(!/· 0\.0%/.test($('auditGrid').children[0].textContent))
id='2';$('garageSlot').change()
assert.equal($('auditGrid').children.length,0)
await $('auditCompare').onclick()
assert.match($('auditStatus').textContent,/먼저/)
assert.equal(db.size,1)
