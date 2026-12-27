import assert from 'node:assert/strict'
import { Vector3, PerspectiveCamera } from '../dist/t.js'
import { mat, sheet, side } from '../dist/v2/b/mat.js'
import { slots, cut, orientation, align, overlap } from '../dist/v2/b/session.js'
import { preflight } from '../dist/v2/b/inspect.js'

assert.equal(mat.length,16)
assert.equal(side,28)
assert.match(sheet(),/width="210mm" height="297mm"/)
assert.match(sheet(),/M55 270H155/)
assert.equal(new Set(mat.map(t=>t.id)).size,mat.length)
assert.equal(slots.length,17)
assert.equal(slots[8].top,true)
for (let i=0;i<8;i++) assert.equal(slots[i].yaw,slots[i+9].yaw)
assert.ok(orientation(0,{yaw:90,elevation:20}))
assert.ok(orientation(9,{yaw:0,elevation:20}))
assert.equal(orientation(0,{yaw:359,elevation:20}),'')
assert.ok(orientation(8,{yaw:0,elevation:55}))
assert.ok(preflight({tags:[]},0).error)

const width=600,height=800
const shots=slots.map(slot=>{
  const c=new PerspectiveCamera(58,width/height,1,3000)
  const a=slot.yaw*Math.PI/180, el=(slot.top?90:slot.high?45:20)*Math.PI/180, r=340*Math.cos(el)
  if (slot.top) c.up.set(0,0,-1)
  c.position.set(r*Math.sin(a),340*Math.sin(el),r*Math.cos(a))
  c.lookAt(0,60,0); c.updateMatrixWorld()
  const points=mat.flatMap(({id,corners})=>corners.map(({x,z})=>{
    const p=new Vector3(x,0,z).project(c)
    return {x,z,id,u:(p.x+1)*width*.5,v:(1-p.y)*height*.5}
  }))
  return {width,height,points}
})
assert.equal(align(shots,17).length,17)
const first=align(shots,9)
assert.throws(()=>align([{...shots[0],width:550},...shots.slice(1)],17),e=>e.index===0)
assert.throws(()=>align([null,...shots.slice(1)],9),e=>e.index===0)
shots[11]=shots[0]
assert.throws(()=>align(shots,17),e=>e.index===11)
assert.deepEqual(align(shots,9),first)
shots[1]={...shots[1],width:500}
assert.throws(()=>align(shots,9),e=>e.index===1)
assert.throws(()=>align([],17))
const rgba=new Uint8ClampedArray(80*80*4).fill(255)
for (let y=15;y<65;y++) for (let x=15;x<65;x++) rgba.set([4,3,7],4*(x+80*y))
const tags=[{corners:[{x:25,y:25},{x:35,y:25},{x:35,y:35},{x:25,y:35}]}]
const mask=cut({width:80,height:80,rgba,tags},43)
assert.equal(mask[30*80+30],0)
assert.equal(mask[50*80+30],1)
assert.equal(overlap(new Uint8Array([1,0,1]),new Uint8Array([0,0,0,255,0,0,0,255,0,0,0,0])),1/3)
assert.equal(overlap(new Uint8Array(1),new Uint8Array(4)),null)
console.log('1-B shot sequence, independent camera fits, failure indices, ink removal, IoU passed')
