import test from 'node:test'
import assert from 'node:assert/strict'
import {foreground,resample} from '../dist/v2/auto9/isnet.js'

const w=60,h=50
const paint=(...boxes)=>{
  const p=new Float32Array(w*h)
  for(const [x0,y0,x1,y1,v] of boxes)for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)p[y*w+x]=v
  return p
}
const at=(m,x,y)=>m[y*w+x]

test('dim parts of the machine survive and narrow gaps close',()=>{
  // The wing is uncertain (.2) and separated by a three-pixel crack.
  const m=foreground(paint([10,10,30,40,.9],[33,12,50,30,.2]),w,h)
  assert.equal(at(m,40,20),1)
  assert.equal(at(m,31,20),1)
  assert.equal(at(m,5,5),0)
})
test('a wide opening stays open and the outline does not grow',()=>{
  const m=foreground(paint([10,10,50,40,.9],[25,15,35,35,.01]),w,h)
  assert.equal(at(m,30,25),0)
  assert.equal(at(m,9,20),0)
  assert.equal(at(m,10,20),1)
})
test('specks and uncertain islands go, confident separate parts stay',()=>{
  const m=foreground(paint([10,10,30,40,.9],[50,5,52,7,.9],[45,20,55,25,.2],[45,35,55,40,.9]),w,h)
  assert.equal(at(m,51,6),0)
  assert.equal(at(m,50,22),0)
  assert.equal(at(m,50,37),1)
})
test('resampling keeps orientation, range and constant areas',()=>{
  const map=new Float32Array(16)
  for(let y=0;y<4;y++)for(let x=0;x<4;x++)map[y*4+x]=2+x
  const out=resample(map,2,1/3,8,4,4)
  assert.ok(Math.abs(out[0])<1e-6&&Math.abs(out[7]-1)<1e-6)
  for(let x=1;x<8;x++)assert.ok(out[x]>=out[x-1])
  assert.deepEqual([...out.slice(0,8)],[...out.slice(24,32)])
})
