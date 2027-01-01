import test from 'node:test'
import assert from 'node:assert/strict'
import {safeStride,walkable} from '../dist/v2/artic/stride.js'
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
test('발바닥 높이가 달라 걸음이 나오지 않으면 골반을 낮춰 걷는다',()=>{
  const rig=fixture()
  for(const side of ['R','L'])for(const d of [.01,.03,.06]){
    const uneven={...rig,soles:{R:0,L:0,[side]:d*rig.height}},walk=walkable(uneven),next={...uneven,...walk}
    assert.ok(walk.stride>=.1*rig.stride,side+d)
    for(let i=0;i<256;i++)for(const foot of Object.values(pose(next,'walk',i/256).feet))
      if(foot.planted)assert.ok(foot.end.distanceTo(foot.target)<1e-3*rig.height)
  }
  // 아무리 어긋나도 전투를 막지 않는다.
  assert.ok(walkable({...rig,soles:{R:0,L:rig.height}}).stride>0)
  // 이미 걸을 수 있는 기체는 그대로 둔다.
  const even={...rig,stride:.04}
  assert.deepEqual(walkable(even),{stride:safeStride(even),sink:0})
})
