import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'

const read=name=>fs.readFileSync(new URL('../data/'+name,import.meta.url),'utf8')
const config=createConfig(read('ironframe_combat_balance.json'),read('ironframe_runtime_ext.json'))
const make=(frame,at={})=>{const c=new CombatCore(config,{frame});Object.assign(c.mover,at);return c}
const now=c=>c.snapshot().unit
const near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<e,a+' is not '+b)
const until=(c,state,command={},limit=900)=>{let n=0;while(now(c).state!==state){assert.ok(n++<limit,'never '+state);c.tick(command)}return n}

test('a held dash starts after three ticks at each frame speed',()=>{
  for(const [frame,speed] of [['medium_standard',28],['light_high_mobility',31.36],['heavy_firepower',24.64],['stripped_emergency',33.04]]){
    const c=make(frame)
    c.tick({x:1,boost:true,pressed:['boost']})
    for(let i=0;i<2;i++)c.tick({x:1,boost:true})
    const x=now(c).x
    for(let i=0;i<30;i++)c.tick({x:1,boost:true})
    near(now(c).x-x,speed/2)
  }
})

test('redline makes a dash eight percent faster',()=>{
  const c=make();c.thermal.heat=70
  c.tick({z:-1,boost:true,pressed:['boost']});for(let i=0;i<3;i++)c.tick({z:-1,boost:true})
  assert.equal(now(c).redline,true)
  const z=now(c).z;c.tick({z:-1,boost:true});near(z-now(c).z,30.24/60)
})

test('a tapped dash still moves for nine ticks and then walks',()=>{
  const c=make();c.tick({x:1,pressed:['boost']})
  let n=1;while(now(c).state==='BoostDash'){c.tick({});n++}
  assert.equal(n,13)
  near(now(c).x,3*12/60+9*28/60)
})

test('a step covers seven metres in fifteen ticks and eases out',()=>{
  const c=make();c.tick({x:1,pressed:['step']})
  const first=now(c).x
  for(let i=0;i<10;i++)c.tick()
  assert.ok(now(c).x/7>.92)
  for(let i=0;i<4;i++)c.tick()
  near(now(c).x,7);assert.equal(now(c).state,'WalkIdle')
  assert.ok(first>.9)
  c.tick();near(now(c).x,7)
  const d=make();let cut=0;d.tick({pressed:['step']})
  for(let i=0;i<30;i++){cut+=now(d).cuttingHoming;d.tick()}
  assert.equal(cut,11)
  near(now(d).z,7)
})

test('a step out of a dash pays the cancel heat',()=>{
  const c=make();c.tick({x:1,boost:true,pressed:['boost']});c.tick({x:1,boost:true})
  c.tick({x:-1,boost:true,pressed:['step']})
  near(now(c).heat,12+18+6);assert.equal(now(c).state,'ChaffStep')
})

test('holding boost with a neutral stick climbs; free fall is 70 and 90 ticks',()=>{
  const c=make();c.tick({boost:true,pressed:['boost']})
  for(let i=0;i<59;i++)c.tick({boost:true})
  near(now(c).y,15,.04);near(now(c).heat,16)
  for(const [height,ticks] of [[15,70],[25,90]]){
    const d=make('medium_standard',{y:height});d.thermal.airborne=true;d.thermal.state='Airborne';d.thermal.heat=30
    assert.equal(until(d,'LandingVent'),ticks)
    assert.equal(now(d).y,0)
  }
})

test('a tap jump rises and lands, and the ceiling holds at 35 metres',()=>{
  const c=make();c.tick({pressed:['boost']});let top=0
  for(let i=0;i<300&&now(c).state!=='LandingVent';i++){c.tick();top=Math.max(top,now(c).y)}
  assert.ok(top>3.4&&top<4,String(top));assert.equal(now(c).state,'LandingVent')
  const h=make('stripped_emergency');h.tick({boost:true,pressed:['boost']})
  for(let i=0;i<200;i++)h.tick({boost:true})
  assert.equal(now(h).y,35)
})

test('an air dash keeps its height and then falls',()=>{
  const c=make();c.tick({boost:true,pressed:['boost']});for(let i=0;i<30;i++)c.tick({boost:true})
  c.tick({});c.tick({x:1,boost:true,pressed:['boost']})
  const y=now(c).y;for(let i=0;i<30;i++)c.tick({x:1,boost:true})
  assert.equal(now(c).y,y);assert.equal(now(c).state,'BoostDash')
  until(c,'LandingVent')
})

test('landing stops the unit for the whole recovery',()=>{
  const c=make('medium_standard',{y:.005});c.thermal.airborne=true;c.thermal.state='Airborne';c.thermal.heat=50
  c.tick({x:1});assert.equal(now(c).stateTicks,21)
  const x=now(c).x;for(let i=0;i<21;i++)c.tick({x:1})
  assert.equal(now(c).x,x);c.tick({x:1});near(now(c).x-x,.2)
})

test('an input in the last seven recovery ticks fires on the first free tick',()=>{
  // Recovery fills ticks 1 to 21 after touchdown, so tick 22 is the first free.
  for(const [at,fires] of [[14,false],[15,true],[18,true],[21,true]])for(const kind of ['step','boost']){
    const c=make('medium_standard',{y:.005});c.thermal.airborne=true;c.thermal.state='Airborne';c.thermal.heat=50
    c.tick()
    for(let i=1;i<=21;i++){
      c.tick({x:1,pressed:i===at?[kind]:[]})
      assert.ok(['LandingVent','WalkIdle'].includes(now(c).state))
    }
    c.tick({x:1})
    assert.equal(now(c).state,fires?kind==='step'?'ChaffStep':'BoostDash':'WalkIdle',kind+' at '+at)
  }
})

test('one press acts once and the newest press wins',()=>{
  const c=make();c.tick({x:1,pressed:['step']});for(let i=0;i<40;i++)c.tick({x:1})
  near(now(c).heat,18-18*.25)
  const d=make();d.tick({x:1,pressed:['boost','step']});assert.equal(now(d).state,'ChaffStep')
})

test('an overheated unit can only walk slowly',()=>{
  const c=make();c.thermal.heat=99;c.tick({x:1,pressed:['step']})
  assert.equal(now(c).state,'OverheatShutdown')
  const x=now(c).x;for(let i=0;i<60;i++)c.tick({x:1,boost:true,guard:true})
  near(now(c).x-x,7.8);assert.equal(now(c).state,'OverheatShutdown')
})

test('guarding stands still until released',()=>{
  const c=make();for(let i=0;i<20;i++)c.tick({x:1,guard:true})
  assert.equal(now(c).x,0);assert.equal(now(c).guarding,true)
  c.tick({x:1});near(now(c).x,.2);assert.equal(now(c).guarding,false)
})

test('the same commands replay to the same state, and values stay finite',()=>{
  const play=()=>{
    let seed=7;const r=()=>(seed=seed*16807%2147483647)/2147483647
    const c=make('light_high_mobility')
    for(let i=0;i<20000;i++){
      c.tick({x:r()*2-1,z:r()*2-1,boost:r()<.6,guard:r()<.1,pressed:r()<.08?[r()<.5?'boost':'step']:[]})
      if(r()<.02)c.thermal.receiveHit(15)
      const u=now(c)
      assert.ok(u.heat>=0&&u.heat<=100&&u.y>=0&&u.y<=35&&Math.abs(u.x)<=124&&Math.abs(u.z)<=124)
      assert.ok(Number.isInteger(u.stateTicks)&&u.stateTicks>=0)
      if(u.y>0)assert.ok(c.thermal.airborne)
    }
    return c.snapshot()
  }
  assert.deepEqual(play(),play())
})
