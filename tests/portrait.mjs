import assert from 'node:assert/strict'
import {plate} from '../dist/contour.js'
import {extract,classify} from '../dist/reconstruct.js'
import {wrists,fins} from '../dist/photo-detail.js'
const w=400,h=500,data=new Uint8ClampedArray(w*h*4),mask=new Uint8Array(w*h)
const p={w,h,mask,raw:{data},bounds:[60,10,280,470]}
const m={x:200,neck:150,hip:260,knee:340,floor:480,index:0,span:64}
function bar(x,y,width,green=130){
 for(let i=y*w+x;i<y*w+x+width;i++){
  mask[i]=1;data.set([20,green,20,255],4*i)
 }
}
for(let y=95;y<150;y++)bar(180,y,40,55)
for(const s of [-1,1]){
 for(let y=10;y<130;y++){
  if(y>=95&&s>0)continue
  bar(193+s*Math.round(68-.32*(y-10)),y,14)
 }
 for(let y=190;y<289;y++){
  const d=Math.abs(y-(250+s*9))<3?6:13
  bar(200+s*84-d,y,2*d,y<250+s*9?170:10)
 }
}
m.wrists=wrists(p,m)
m.fins=fins(p,m,95)
assert.equal(m.fins.length,2)
for(const s of [-1,1]){
 const y=250+s*9
 assert.equal(classify(m,200+s*84,y-6),'lower')
 assert.equal(classify(m,200+s*84,y+6),'fist')
}
const parts=extract(p,m),pack=parts.find(o=>o.name==='pack').shape
assert.equal(pack.paths.length,2)
assert(pack.skin&&pack.mount)
assert.deepEqual(pack.paths.map(path=>Math.max(...path.map(x=>x[1]))).sort((a,b)=>b-a),[1000,Math.round(1000*85/120)])
assert.equal(classify(m,200,121),'head')
assert.equal(parts.filter(o=>o.name==='fist').length,2)
const fills=[]
const g=new Proxy({createLinearGradient(){return {addColorStop(){}}},fillRect(){fills.push(this.fillStyle)}},{get:(o,k)=>o[k]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>g})}
for(let i=0;i<5;i++)plate(['머리'],parts.find(o=>o.name==='head').shape,i,null,1,true)(g)
assert(!fills.includes('#83fff1')&&!fills.includes('#0c192b'))
console.log('OK · independent wrists, interrupted fins, original face in all projections')
