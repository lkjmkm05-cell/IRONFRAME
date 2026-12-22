import assert from 'node:assert/strict'
import {locate,extract,classify,proportions,reflect} from '../dist/reconstruct.js'
import {animate} from '../dist/rig.js'
import {Motion} from '../dist/motion.js'
const w=360,h=400,mask=new Uint8Array(w*h),raw={data:new Uint8ClampedArray(w*h*4).fill(230)}
function rect(x,y,a,b){for(let j=y;j<y+b;j++)mask.fill(1,j*w+x,j*w+x+a)}
rect(160,25,40,55);rect(136,80,88,120)
for(const x of [101,229])rect(x,81,30,148)
for(const x of [133,190])rect(x,200,38,184)
const p={mask,w,h,raw,bounds:[101,25,158,359]}
const front=locate(p,0)
assert(Math.abs(front.x-180)<2)
const parts=extract(p,front)
assert.equal(new Set(parts.map(o=>o.name)).size,11)
assert.equal(parts.filter(o=>o.name==='shin').length,2)
assert.deepEqual(reflect(reflect(parts[0].shape)),parts[0].shape)
assert.notEqual(proportions(front).leg,proportions({...front,hip:front.hip+35}).leg)
mask.fill(0);rect(160,65,50,319);rect(45,16,86,96)
for(let y=200;y<320;y++)rect(140-(y-200),y,13,1)
p.bounds=[21,16,189,368]
const side=locate(p,2)
assert(Math.abs(side.x-185)<2)
assert.equal(classify(side,60,280),'blade')
assert.equal(classify(side,80,48),'pack')
const list=extract(p,side)
for(const n of ['blade','pack','head'])assert(list.some(o=>o.name===n))
const ctx=new Proxy({},{get:(o,k)=>o[k]||((...args)=>assert(args.every(Number.isFinite)))})
const m=new Motion(),pos={x:0,z:0}
const model=()=>({parts:new Proxy({},{get:()=>()=>{}})})
model.fit=()=>proportions(front)
for(let i=0;i<120;i++){
 if(i%30===0)m.act('slash')
 m.update(pos,1/60,{speed:4,heading:i*.04})
 const feet=m.feet.map(f=>({...f,side:f.k*80,forward:30,px:f.k*80,py:0}))
 animate(ctx,model,400,{...m.pose(),feet,index:i%8,bearing:i*.04,t:i/60,aim:0,recoil:0})
}
console.log('OK · 11 armour types, equipment isolation, proportions, reflection, 8 directions')
