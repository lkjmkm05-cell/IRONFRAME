import assert from 'node:assert/strict'
import {profileArm,forAssembly} from '../dist/profile-cut.js'
import {partition} from '../dist/reconstruct.js'
import {zoom} from '../dist/zoom.js'
for(const dir of [-1,1]){
 const w=600,h=800,hub=300
 const src={x:hub+dir*22,neck:179,hip:377,knee:525,floor:751,side:true,index:dir===1?2:6,
  cut:{dir,cap:[260,149,80,72]},wrists:[{x:hub+dir*37,v:.82}]}
 const m=forAssembly(src,{wide:true})
 assert.equal(forAssembly(src,{}),src)
 assert.equal(forAssembly(m,{wide:true}),m)
 assert.equal(forAssembly({...src,adjusted:true},{wide:true}).neck,179)
 assert.equal(profileArm(m,hub,260),'upper')
 assert.equal(profileArm(m,hub+dir*24,365),'lower')
 assert.equal(profileArm(m,hub+dir*44,441),'fist')
 assert.equal(profileArm(m,hub+dir*86,365),null)
 const mask=new Uint8Array(w*h)
 for(let y=150;y<475;y++)mask.fill(1,y*w+190,y*w+410)
 const grid=partition({w,h,mask,raw:{data:new Uint8Array(w*h*4)}},m)
 const at=(offset,y)=>grid.items[grid.owner[y*w+hub+dir*offset]-1]?.name
 assert.equal(at(0,184),'cap')
 assert.equal(at(22,365),'lower')
 assert.equal(at(86,365),undefined)
 assert.equal(at(44,441),'fist')
}
let toolbar
const flags=new Set()
const el=()=>({children:[],set innerHTML(s){this.children=Array.from(s.matchAll(/<button/g),el)},setAttribute(){},append(x){this.children.push(x)}})
globalThis.document={createElement:el}
globalThis.window={addEventListener(){}}
const host={addEventListener(){},classList:{toggle(k,t){t?flags.add(k):flags.delete(k)},contains:k=>flags.has(k)}}
zoom({after(x){toolbar=x},parentElement:host,closest(){},clientWidth:360,clientHeight:320},true)
const [,home,plus,toggle]=toolbar.children
plus.onclick();toggle.onclick()
assert(flags.has('magnified')&&flags.has('inspectModel'))
home.onclick()
assert.equal(flags.size,0)
console.log('Profile arms, manual adjustments and inspection controls passed')
