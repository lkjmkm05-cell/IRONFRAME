import assert from 'node:assert/strict'
import {refineSeams,recoverBoot} from '../dist/seams.js'
const w=140,h=240,mask=new Uint8Array(w*h),data=new Uint8ClampedArray(w*h*4)
const p={w,h,mask,raw:{data}},m={index:0,neck:20,floor:230,x:70,knee:126}
const items=[{name:'upper',k:1},{name:'lower',k:1}]
function run(mode){
 const owner=new Uint8Array(w*h),expected=owner.slice()
 for(let x=25;x<86;x++)for(let y=30;y<136;y++){
  const i=y*w+x,edge=80+Math.round(3*Math.cos(x/8))
  mask[i]=1;owner[i]=y<80?1:2;expected[i]=y<edge?1:2
  const c=mode==='flat'?80:mode==='decal'?(x<30&&y===82?255:80):y<edge?165:44
  data.set([c,c,c,255],i*4)
 }
 const before=owner.slice()
 const n=refineSeams(p,m,items,owner)
 if(mode==='curve'){
  assert(n>80);assert.deepEqual(owner,expected)
 }else{assert.equal(n,0);assert.deepEqual(owner,before)}
}
for(const mode of ['curve','flat','decal'])run(mode)
items[1].k=-1;run('mismatch')
mask.fill(0)
const labels=new Uint8Array(w*h),legs=[{name:'shin',k:1},{name:'foot',k:1}]
for(let y=150;y<=207;y++)for(let x=y>190?12:39;x<56;x++){
 const i=y*w+x;mask[i]=1
 if(x>=39)labels[i]=1
}
const empty=labels.slice()
empty.fill(0)
assert.equal(recoverBoot(p,m,legs,empty),0)
assert(recoverBoot(p,m,legs,labels)>120)
assert.equal(labels[202*w+25],2)
assert.equal(labels[175*w+42],1)
assert.equal(recoverBoot(p,m,legs,labels),0)
console.log('Curved seam, flat colour, decal, side isolation, elevated foot and missing shin passed')
