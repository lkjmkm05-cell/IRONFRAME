import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {FixedClock,interpolate} from '../dist/v2/duel/clock.js'
import {CombatCore} from '../dist/v2/combat/core.js'
import {createConfig} from '../dist/v2/combat/config.js'

const read=name=>fs.readFileSync(new URL('../data/'+name,import.meta.url),'utf8')
const balance=read('ironframe_combat_balance.json'),ext=read('ironframe_runtime_ext.json')
const config=createConfig(balance,ext)

test('the same seconds give the same state at any display rate',()=>{
  const results=[30,60,90,120,144].map(fps=>{
    const core=new CombatCore(config)
    const clock=new FixedClock(()=>core.tick({x:.6,z:-.8}))
    for(let i=0;i<=fps*5;i++)clock.advance(1000+i*1000/fps)
    return core.snapshot()
  })
  assert.equal(results[0].tick,300)
  for(const r of results)assert.deepEqual(r,results[0])
})

test('a stall runs at most six ticks and is not caught up later',()=>{
  let ticks=0
  const clock=new FixedClock(()=>ticks++)
  clock.advance(0);assert.equal(ticks,0)
  clock.advance(1000);assert.equal(ticks,6)
  clock.advance(1000+1000/60);assert.equal(ticks,7)
  clock.advance(500);assert.equal(ticks,7)
})

test('resuming after a pause does not replay the paused time',()=>{
  let ticks=0
  const clock=new FixedClock(()=>ticks++)
  clock.advance(0);clock.advance(25)
  clock.reset()
  assert.equal(clock.advance(90000),0)
  assert.equal(ticks,1)
})

test('alpha is the unspent part of a tick',()=>{
  const clock=new FixedClock(()=>{})
  clock.advance(0)
  assert.ok(Math.abs(clock.advance(25)-.5)<1e-9)
})

test('only position and heading are interpolated',()=>{
  const a={tick:1,unit:{x:0,z:0,yaw:3.1,warp:0}},b={tick:2,unit:{x:2,z:4,yaw:-3.1,warp:0}}
  const mid=interpolate(a,b,.5)
  assert.equal(mid.tick,2)
  assert.deepEqual([mid.unit.x,mid.unit.z],[1,2])
  assert.ok(Math.abs(Math.abs(mid.unit.yaw)-Math.PI)<1e-9)
  b.unit.warp=1
  assert.equal(interpolate(a,b,.5).unit.x,2)
})

test('walking uses the configured speed and stops at the arena wall',()=>{
  const core=new CombatCore(config)
  const {x,z}=core.snapshot().unit
  for(let i=0;i<60;i++)core.tick({x:3,z:4})
  const moved=core.snapshot().unit
  assert.ok(Math.abs(Math.hypot(moved.x-x,moved.z-z)-12)<1e-9)
  for(let i=0;i<3000;i++)core.tick({x:1,z:1})
  assert.deepEqual([core.snapshot().unit.x,core.snapshot().unit.z],[124,124])
  core.tick({x:NaN,z:Infinity})
  assert.ok(Number.isFinite(core.snapshot().unit.x))
})

test('a reloaded config waits for the next tick and keeps the match running',()=>{
  const core=new CombatCore(config)
  for(let i=0;i<10;i++)core.tick({x:1})
  const before=core.snapshot()
  const fast=JSON.parse(balance);fast.base_movement.walk_speed_mps=24
  const next=createConfig(JSON.stringify(fast),ext)
  core.useConfig(next)
  assert.equal(core.config,config)
  assert.deepEqual(core.snapshot(),before)
  core.tick({x:1})
  assert.equal(core.config,next)
  assert.equal(core.snapshot().tick,11)
  assert.ok(Math.abs(core.snapshot().unit.x-before.unit.x-.4)<1e-9)
})
