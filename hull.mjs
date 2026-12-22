import assert from 'node:assert/strict'
import {hull} from '../dist/hull.js'
import {layers} from '../dist/relief.js'
import {Motion} from '../dist/motion.js'
import {animate} from '../dist/rig.js'
function skin(radius){
 return {H:40,rgba:new Uint8Array(4),rows:Array.from({length:40},()=>[.5-radius,.5+radius])}
}
const front=skin(.5),wide=hull([front]),narrow=hull([front,skin(.25),skin(.3),null,skin(.4)])
const max=(volume,axis)=>Math.max(...volume.ring(.5).map(axis))
assert(max(narrow,([x,z])=>z)<.32)
assert(max(narrow,([x,z])=>x)<.46)
assert(max(narrow,([x,z])=>(x+z)/Math.SQRT2)<.36)
assert(max(wide,([x,z])=>z)>.5)
assert.equal(narrow.camera(12).i,2)
const shear=skin(.3)
shear.rows=shear.rows.map(([a,b],i)=>[a+i*.006,b+i*.006])
const view=hull([shear],true).camera(0)
const path=[0,.5,1].map(t=>view.project(.2,0,t))
assert(Math.abs(path[0]+path[2]-2*path[1])<1e-7)
const box={paths:[[[0,0],[1000,0],[1000,1000],[0,1000]]]}
for(const k of [-1,1]){
 const tags=layers(box,k,false).map(s=>s.tag)
 for(const tag of ['wing','nozzle','guard'])assert(tags.includes(tag))
}
const crown={paths:[[[0,0],[90,0],[90,450],[910,450],[910,0],[1000,0],[1000,1000],[0,1000]]]}
assert.deepEqual(new Set(layers(crown,0,true).map(a=>a.tag)),new Set(['face','antenna']))
const model=()=>({})
model.fit=()=>({arm:150,elbow:.5,shoulder:-22})
let checked=0
for(const attack of [0,.25,.5,.85]){
 const feet=[-1,1].map(k=>({k,side:k*110,forward:0,lift:0,px:0,py:0}))
 animate(new Proxy({},{get:()=>()=>{}}),model,1168,{...new Motion(0).pose(),attack,feet,bearing:0,index:0,aim:0,recoil:0,t:0,solid({arms}){
  for(const {shoulder,elbow} of arms){
   assert(Math.abs(Math.hypot(shoulder.xyz[1]-elbow.xyz[1],shoulder.xyz[2]-elbow.xyz[2])-150)<1e-6);checked++
  }
 }})
}
assert.equal(checked,8)
console.log('Hull intersections, planar UVs, layered pods, crown and arm lengths passed')
