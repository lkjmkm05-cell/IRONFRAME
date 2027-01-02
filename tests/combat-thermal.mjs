import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createConfig} from '../dist/v2/combat/config.js'
import {ThermalUnit} from '../dist/v2/combat/thermal.js'

const read=name=>fs.readFileSync(new URL('../data/'+name,import.meta.url),'utf8')
const config=createConfig(read('ironframe_combat_balance.json'),read('ironframe_runtime_ext.json'))
const unit=(frame='medium_standard',heat=0)=>Object.assign(new ThermalUnit(config,frame),{heat})
const run=(u,n)=>{for(let i=0;i<n;i++)u.tick()}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' is not '+b)

test('Test 1: redline covers 80 up to but not including 100',()=>{
  for(const [heat,redline] of [[79.9,false],[80,true],[99,true],[99.4,true],[99.999,true]]){
    const u=unit('medium_standard',heat)
    assert.equal(u.isRedline,redline,String(heat));assert.equal(u.isOverheated,false)
  }
})

test('Test 2: landing recovery adds the redline penalty once',()=>{
  const expected={medium_standard:[21,29],light_high_mobility:[18,26],heavy_firepower:[25,33],stripped_emergency:[17,25]}
  for(const [frame,ticks] of Object.entries(expected))[50,85].forEach((heat,i)=>{
    const u=unit(frame,heat);u.airborne=true
    u.triggerLanding()
    assert.equal(u.state,'LandingVent');assert.equal(u.stateTicks,ticks[i],frame)
    run(u,ticks[i]-1);assert.equal(u.state,'LandingVent')
    run(u,1);assert.equal(u.state,'WalkIdle');assert.equal(u.heat,0)
  })
})

test('Test 3: ground cooling starts on the 24th tick',()=>{
  const u=unit();u.addHeat(30,'action')
  run(u,23);assert.equal(u.heat,30)
  run(u,1);assert.equal(u.heat,29.75)
  run(u,118);assert.equal(u.heat,.25)
  run(u,1);assert.equal(u.heat,0)
})

test('Test 4: two redline hits force a 66 tick shutdown',()=>{
  const u=unit('medium_standard',90)
  u.receiveHit();assert.equal(u.heat,96);assert.equal(u.isOverheated,false)
  u.receiveHit();assert.equal(u.state,'OverheatShutdown');assert.equal(u.stateTicks,66)
  run(u,65);assert.equal(u.isOverheated,true);assert.equal(u.heat,100)
  run(u,1);assert.equal(u.heat,0);assert.equal(u.state,'WalkIdle')
})

test('the number of hits to overheat follows the spec table',()=>{
  for(const [heat,hits] of [[80,4],[81.9,4],[82,3],[85,3],[87.9,3],[88,2],[93.9,2],[94,1],[99.9,1]]){
    const u=unit('heavy_firepower',heat);let n=0
    while(!u.isOverheated){u.receiveHit();n++}
    assert.equal(n,hits,String(heat))
  }
  const cool=unit('medium_standard',79);cool.receiveHit();assert.equal(cool.heat,79)
})

test('Test 5: a guarded hit uses only the guard multiplier',()=>{
  for(const [frame,heat] of [['light_high_mobility',16.5],['heavy_firepower',12]]){
    const u=unit(frame)
    assert.ok(u.startGuard())
    run(u,config.ticks.guardDeploy);assert.ok(u.isGuarding)
    assert.equal(u.heat,0)
    u.receiveHit(15);near(u.heat,heat)
  }
  const late=unit('medium_standard',85);late.startGuard();run(late,4)
  assert.equal(late.isGuarding,false)
  late.receiveHit(15);assert.equal(late.heat,91)
  const held=unit('light_high_mobility');held.startGuard();run(held,5+60);near(held.heat,11)
})

test('Test 6: a cancelled step heats, cuts homing, then overheat locks it',()=>{
  const u=unit('medium_standard',0);u.startDash();run(u,12);u.heat=70
  assert.equal(u.startStep(),true)
  near(u.heat,94);assert.equal(u.isRedline,true);assert.equal(u.homingCutTicks,11)
  assert.equal(u.startStep(),false)
  run(u,11);assert.equal(u.homingCutTicks,0)
  run(u,4);assert.equal(u.state,'WalkIdle')
  assert.equal(u.startStep(),true)
  assert.equal(u.state,'OverheatShutdown');assert.equal(u.homingCutTicks,0)
  for(const action of ['startStep','startDash','startAscent','startGuard'])assert.equal(u[action](),false,action)
})

test('overheating during a step clears its homing cut',()=>{
  const u=unit('medium_standard',78);u.startStep();assert.equal(u.homingCutTicks,11)
  u.receiveHit();assert.equal(u.isOverheated,true);assert.equal(u.homingCutTicks,0)
})

test('dash and ascent heat follow the frame and overheat on time',()=>{
  const u=unit();u.startDash();assert.equal(u.heat,12)
  run(u,3);assert.equal(u.heat,12)
  run(u,90);near(u.heat,33)
  // Seconds of pure dashing until redline and until overheat.
  const expected={medium_standard:[4.86,6.29],light_high_mobility:[5.49,7.08],heavy_firepower:[4.11,5.35],stripped_emergency:[5.87,7.55]}
  for(const [frame,seconds] of Object.entries(expected)){
    const d=unit(frame);d.startDash();let n=0,red
    while(!d.isOverheated){d.tick();n++;if(d.isRedline)red??=n}
    ;[red,n].forEach((ticks,i)=>assert.ok(Math.abs((ticks-3)/60-seconds[i])<=1/60+.005,frame+' '+(ticks-3)/60))
  }
  const up=unit();up.startAscent();run(up,60);near(up.heat,16)
})

test('heat taken while venting is not erased, and early exits keep the rest',()=>{
  const u=unit('medium_standard',95);u.airborne=true;u.triggerLanding()
  run(u,1);u.receiveHit();run(u,28)
  assert.equal(u.state,'WalkIdle');near(u.heat,6)
  const half=unit('medium_standard',42);half.airborne=true;half.triggerLanding();run(half,10);near(half.heat,22)
  for(const action of ['startStep','startDash','startAscent','startGuard'])assert.equal(half[action](),false)
})

test('the air never cools, and a cold landing has no recovery',()=>{
  const u=unit('medium_standard',40);u.airborne=true;u.state='Airborne'
  run(u,200);assert.equal(u.heat,40)
  const cold=unit();cold.airborne=true;cold.triggerLanding();assert.equal(cold.state,'WalkIdle')
  const hot=unit('medium_standard',99);hot.airborne=true;hot.startStep()
  hot.triggerLanding();assert.equal(hot.state,'OverheatShutdown')
  run(hot,66);assert.equal(hot.state,'WalkIdle')
})
