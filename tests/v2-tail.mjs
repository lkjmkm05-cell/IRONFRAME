import test from 'node:test'
import assert from 'node:assert/strict'
import {hanging} from '../dist/v2/artic/hanging.js'

// 높이 0에서 잘린 기둥. x0에서 x1까지 너비가 있고 low까지 내려간다.
let serial=0
const pole=(x0,x1,low)=>{
  const a=serial;serial+=4
  return [{ids:[a,a+1,a+2],x:x0,y:low,touch:true},{ids:[a+1,a+2,a+3],x:x1,y:low,touch:true}]
}
const options={axis:0,foot:{R:-.8,L:-.8}}
test('두 다리 사이로 바닥까지 내려온 꼬리는 다리가 아니다',()=>{
  assert.deepEqual([...hanging([...pole(-.3,-.1,-1),...pole(-.04,.05,-1),...pole(.1,.3,-1)],options)],[2,3])
})
test('다리가 한쪽만 확인되면 가운데 덩어리를 떼지 않는다',()=>{
  assert.equal(hanging([...pole(-.3,-.1,-1),...pole(-.04,.05,-1)],options).size,0)
})
test('축을 조금 넘은 다리는 그대로 다리다',()=>{
  assert.equal(hanging([...pole(-.3,.01,-1),...pole(.05,.3,-1)],options).size,0)
})
