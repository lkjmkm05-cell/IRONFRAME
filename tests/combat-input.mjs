import test from 'node:test'
import assert from 'node:assert/strict'
import {InputState} from '../dist/v2/duel/input.js'

test('a stick and several buttons work from separate pointers',()=>{
  const s=new InputState()
  s.stickDown(1);s.stickMove(1,.5,-.5)
  s.hold(2,'boost');s.hold(3,'guard')
  assert.deepEqual(s.take(),{x:.5,z:-.5,boost:true,guard:true,pressed:['boost']})
  s.stickMove(2,1,1);s.release(2)
  assert.deepEqual(s.take(),{x:.5,z:-.5,boost:false,guard:true,pressed:[]})
  s.release(1);assert.deepEqual(s.take(),{x:0,z:0,boost:false,guard:true,pressed:[]})
})
test('a second finger cannot take over the stick',()=>{
  const s=new InputState();assert.equal(s.stickDown(1),true);assert.equal(s.stickDown(2),false)
  s.stickMove(1,1,0);s.release(2);assert.equal(s.take().x,1)
})
test('a tap between two ticks is delivered exactly once',()=>{
  const s=new InputState();s.hold(1,'step');s.release(1)
  assert.deepEqual(s.take().pressed,['step']);assert.deepEqual(s.take().pressed,[])
})
test('keys and touch share a control until both let go',()=>{
  const s=new InputState();s.hold('Space','boost');s.hold('Space','boost');s.hold(4,'boost')
  assert.deepEqual(s.take().pressed,['boost'])
  s.release('Space');assert.equal(s.take().boost,true);s.release(4);assert.equal(s.take().boost,false)
})
test('direction keys add up and clearing drops everything',()=>{
  const s=new InputState();s.hold('KeyW','up');s.hold('KeyD','right');s.hold(5,'step')
  assert.deepEqual([s.x,s.z],[1,-1]);s.clear()
  assert.deepEqual(s.take(),{x:0,z:0,boost:false,guard:false,pressed:[]})
})
