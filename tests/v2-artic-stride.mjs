import test from 'node:test'
import assert from 'node:assert/strict'
import {safeStride} from '../dist/v2/artic/stride.js'
import {pose} from '../dist/v2/play/pose.js'

function fixture(scale=1){
  // Synthetic test stand with one straight leg and one bent knee.
  const pins={root:[0,5,0],chest:[0,7,0],head:[0,9,0],pack:[0,7,-1]}
  for(const [s,x] of [['L',1],['R',-1]]){
    pins['thigh'+s]=[x,5,0]
    pins['shin'+s]=[x,3,x>0?0:1]
    pins['foot'+s]=[x,1,0]
    pins['skirt'+s]=[x,5,1]
    pins['arm'+s]=[2*x,8,0]
    pins['fore'+s]=[2*x,7,0]
    pins['hand'+s]=[2*x,6,0]
    pins['wing'+s]=[x,8,-1]
  }
  for(const [key,p] of Object.entries(pins))pins[key]=p.map(c=>c*scale)
  return {pins,stride:1,height:10*scale,ground:0,soles:{R:0,L:0}}
}

test('both planted feet stay in reach over a dense walk cycle',()=>{
  const rig=fixture(),original=structuredClone(rig)
  const stride=safeStride(rig)
  assert.deepEqual(rig,original)
  assert.ok(stride>0&&stride<rig.stride)
  const short={...rig,stride}
  assert.ok(Math.abs(safeStride(short)-stride)<1e-9)
  let clamped=false
  for(let i=0;i<512;i++){
    for(const foot of Object.values(pose(rig,'walk',i/512).feet))
      if(foot.planted&&foot.end.distanceTo(foot.target)>1e-4)clamped=true
    for(const foot of Object.values(pose(short,'walk',i/512).feet))
      if(foot.planted)assert.ok(foot.end.distanceTo(foot.target)<1e-9)
  }
  assert.ok(clamped)
})
test('respects shorter requests, uniform scaling and unreachable sole levels',()=>{
  const rig=fixture()
  assert.ok(Math.abs(safeStride(rig)-safeStride(fixture(3)))<1e-5)
  assert.equal(safeStride({...rig,stride:.04}),.04)
  assert.equal(safeStride({...rig,stride:0}),0)
  rig.soles.L=rig.height
  assert.equal(safeStride(rig),0)
})
