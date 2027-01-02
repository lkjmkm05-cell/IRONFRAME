import test from 'node:test'
import assert from 'node:assert/strict'
import {areas,connected,inside,mirror,opposite,tidy} from '../dist/v2/artic/areas.js'
import {journal} from '../dist/v2/artic/edits.js'

// 삼각형이 한 줄로 이어진 띠. 면 f의 이웃은 f-1과 f+1이다.
const strip=n=>{
  const near=new Int32Array(3*n).fill(-1)
  for(let f=0;f+1<n;f++){near[3*f+1]=3*(f+1);near[3*(f+1)]=3*f+1}
  return near
}

test('채우기는 같은 파츠로 이어진 면에서 멈춘다',()=>{
  const labels=Uint8Array.of(0,0,1,1,1,0,1)
  assert.deepEqual(connected(strip(7),labels,3).sort(),[2,3,4])
  assert.deepEqual(connected(strip(7),labels,6),[6])
})

test('자투리는 이웃 파츠로 가고 본체와 직접 칠한 조각은 남는다',()=>{
  const n=400,labels=new Uint8Array(n).fill(0,0,200).fill(1,200),size=new Float64Array(n).fill(1)
  labels[50]=1;labels[300]=0
  const near=strip(n)
  assert.deepEqual(tidy(near,labels,size),{entries:[[50,0],[300,1]],count:2})
  assert.deepEqual(tidy(near,labels,size,f=>f===50),{entries:[[300,1]],count:1})
  // 작은 파츠라도 하나뿐인 덩어리는 본체다.
  const lone=new Uint8Array(n);lone[9]=2
  assert.equal(tidy(near,lone,size).count,0)
})

test('면의 넓이를 잰다',()=>{
  assert.deepEqual([...areas(Float32Array.of(0,0,0, 3,0,0, 0,4,0, 1,1,1, 1,1,1, 1,1,1))],[6,0])
})

test('반대쪽 면은 같은 쪽을 보는 면에서만 찾는다',()=>{
  const tri=(x,y,z)=>[x,y,z, x+.01,y,z, x,y+.01,z],face=(x,y,z)=>[x,y,z,x,y,z,x,y,z]
  // 0 오른쪽 앞, 1 왼쪽 앞, 2 왼쪽 뒤(같은 자리), 3 짝이 없는 면
  const position=Float32Array.from([...tri(.3,.5,.1),...tri(-.307,.5,.1),...tri(-.307,.5,.1),...tri(.3,.9,.1)])
  const normal=Float32Array.from([...face(0,0,1),...face(0,0,1),...face(0,0,-1),...face(0,0,1)])
  assert.deepEqual([...mirror(position,normal,0,1)],[1,0,-1,-1])
  const keys=['head','armR','armL']
  assert.deepEqual([0,1,2].map(i=>opposite(keys,i)),[0,2,1])
})

test('올가미 안쪽을 오목한 모양에서도 가린다',()=>{
  const u=inside([[0,0],[10,0],[10,10],[7,10],[7,3],[3,3],[3,10],[0,10]])
  assert.deepEqual([u(1,8),u(5,8),u(8,8),u(5,1),u(-1,5),u(11,5)],[true,false,true,true,false,false])
})

test('되돌린 것을 다시 하고, 새로 칠하면 다시 할 것이 사라진다',()=>{
  const e=journal({armL:[1,2,3]}),auto=Uint8Array.of(0,0,0,1)
  assert.equal(e.redo(),false)
  e.assign([[0,1],[1,2],[3,1]],auto)
  assert.deepEqual([...e.overrides],[[0,1],[1,2]])
  e.move('armL',[4,5,6])
  e.undo();e.undo()
  assert.equal(e.overrides.size,0)
  assert.equal(e.canRedo,true)
  assert.equal(e.redo(),true)
  assert.deepEqual([...e.overrides],[[0,1],[1,2]])
  e.redo()
  assert.deepEqual(e.pins.armL,[4,5,6])
  e.undo()
  e.paint([2],1,auto)
  assert.equal(e.canRedo,false)
  assert.throws(()=>e.assign([[0,300]],auto))
  e.undo();e.reset()
  assert.equal(e.canRedo,false)
})
