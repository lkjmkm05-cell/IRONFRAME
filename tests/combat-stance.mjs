import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {Vector3} from '../dist/t.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {baseUnit} from '../dist/v2/play/unit.js'
import {pose} from '../dist/v2/artic/motion.js'
import {Stance,decorate,strikeTime} from '../dist/v2/duel/stance.js'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'

const read=name=>fs.readFileSync(new URL('../data/'+name,import.meta.url),'utf8')
const config=createConfig(read('ironframe_combat_balance.json'),read('ironframe_runtime_ext.json'))
const {rig}=createBaseRobotRig()
const still={hp:1,x:0,y:0,z:0,yaw:0,warp:0,stun:0,state:'WalkIdle',attack:null,melee:false}
const swing=age=>({melee:true,attack:{melee:true,age,travel:21,windup:6}})
const follow=(stage,age)=>({melee:true,attack:{melee:true,stage,age,travel:7,windup:6,recovery:18}})
const states=[{state:'BoostDash',vz:28},{state:'ChaffStep',vx:28},{state:'AerialAscent',y:4},{state:'Airborne',y:4},
  {state:'ShieldGuard',guarding:true},{state:'LandingVent'},{state:'OverheatShutdown',vz:7},{stun:30},{vz:12},
  {attack:{melee:false,age:4,travel:6,windup:3}},swing(10),swing(22),follow(2,4),follow(2,9),follow(3,5),follow(3,20),{down:30},{down:30,y:4},{rise:20},{}]

// 팔다리는 관절에서만 돌아야 한다. 이어진 두 파츠가 같은 관절점을 가리키는지 본다.
const joints=['R','L'].flatMap(s=>[['root','thigh'+s,'thigh'+s],['thigh'+s,'shin'+s,'shin'+s],['shin'+s,'foot'+s,'foot'+s],
  ['chest','arm'+s,'arm'+s],['arm'+s,'fore'+s,'fore'+s],['fore'+s,'hand'+s,'hand'+s]]).concat([['root','chest','chest'],['chest','head','head']])
test('every combat state keeps each joint attached while poses blend into one another',()=>{
  const stance=new Stance(rig)
  let worst=0
  for(const state of [...states,...states.toReversed()])for(let i=0;i<20;i++){
    const u={...still,...state,x:(state.vx||0)*i/60,z:(state.vz||0)*i/60}
    stance.update(u,1,10,1/60)
    const {matrices:m}=pose(rig,stance.mode,stance.t)
    decorate(rig,m,stance)
    for(const [a,b,pin] of joints){
      const p=new Vector3(...rig.pins[pin])
      const gap=p.clone().applyMatrix4(m[a]).distanceTo(p.clone().applyMatrix4(m[b]))
      assert.ok(Number.isFinite(gap),state.state+' '+b)
      worst=Math.max(worst,gap)
    }
    for(const k of Object.keys(m))assert.ok(Math.abs(m[k].determinant()-1)<1e-6,k+' must not stretch')
  }
  assert.ok(worst<rig.height*.001,'joint gap '+worst/rig.height)
})
test('the feet stay on the floor when a robot crouches',()=>{
  const stance=new Stance(rig),before=pose(rig,'idle',0).matrices
  for(let i=0;i<60;i++)stance.update({...still,state:'LandingVent'},0,10,1/60)
  const after=decorate(rig,pose(rig,'idle',0).matrices,stance)
  for(const s of ['R','L']){
    const p=new Vector3(...rig.pins['foot'+s])
    assert.ok(Math.abs(p.clone().applyMatrix4(before['foot'+s]).y-p.clone().applyMatrix4(after['foot'+s]).y)<rig.height*.002)
  }
  const top=new Vector3(...rig.pins.head)
  assert.ok(top.clone().applyMatrix4(before.head).y-top.clone().applyMatrix4(after.head).y>rig.height*.05)
})
test('the fist reaches full extension on the tick that lands the hit',()=>{
  assert.equal(strikeTime({age:0,travel:56,windup:6},30),0)
  assert.ok(strikeTime({age:30,travel:56,windup:6},30)<.3,'hold the fist back while charging')
  assert.ok(strikeTime({age:20,travel:56,windup:6},2)>.43)
  assert.equal(strikeTime({age:21,travel:21,windup:6},2),.4375)
  assert.ok(strikeTime({age:39,travel:21,windup:6},2)<1)
})
test('the second strike reaches with the left fist and the third with the foot, both on the hit',()=>{
  const at=(stage,age,id)=>{
    const stance=new Stance(rig)
    for(let i=0;i<30;i++)stance.update({...still,...follow(stage,0)},0,2,1/60)
    for(let i=1;i<=age;i++)stance.update({...still,...follow(stage,i)},0,2,1/60)
    const {matrices:m}=pose(rig,stance.mode,stance.t)
    return new Vector3(...rig.pins[id]).applyMatrix4(decorate(rig,m,stance)[id]).z
  }
  for(const [stage,id] of [[2,'handL'],[3,'footR']]){
    const hit=at(stage,7,id)
    assert.ok(hit>at(stage,1,id)+rig.height*.15,id+' must travel forward')
    for(const age of [2,4,12,18,24])assert.ok(at(stage,age,id)<=hit+rig.height*.01,id+' is furthest on the hit')
  }
})
test('a downed robot lies back, keeps its facing and gets up again',()=>{
  const stance=new Stance(rig),go=(extra,n,aim=0)=>{for(let i=0;i<n;i++)stance.update({...still,...extra},aim,10,1/60)}
  go({},5);go({down:40},30,2)
  assert.ok(stance.fall>.99);assert.ok(Math.abs(stance.yaw)<1e-6)
  go({rise:10},40,2);assert.ok(stance.fall<.01)
})
test('a pause freezes the pose and a respawn starts a fresh one',()=>{
  const stance=new Stance(rig)
  for(let i=0;i<30;i++)stance.update({...still,state:'ShieldGuard'},1,10,1/60)
  const {guard,yaw}=stance
  assert.ok(guard>.95)
  stance.update({...still,state:'ShieldGuard'},2,10,0)
  assert.deepEqual([stance.guard,stance.yaw],[guard,yaw])
  stance.update({...still,warp:1,x:60},-1,10,1/60)
  assert.equal(stance.guard,0)
  assert.ok(Math.abs(stance.yaw+1)<1e-9)
  assert.equal(stance.vx,0,'a respawn is not a sprint')
  stance.update({...still,warp:1},-1,10,1/60)
  assert.equal(stance.vx,0,'neither is a rematch')
})
test('a robot turns to its target to shoot and back to its path to move',()=>{
  const stance=new Stance(rig)
  let x=0
  const walk=extra=>{for(let i=0;i<40;i++)stance.update({...still,x:x+=.2,yaw:Math.PI/2,...extra},0,50,1/60)}
  walk();assert.ok(Math.abs(stance.yaw-Math.PI/2)<.01)
  walk({attack:{melee:false,age:2,travel:6,windup:3}});assert.ok(Math.abs(stance.yaw)<.01)
  walk();assert.ok(Math.abs(stance.yaw-Math.PI/2)<.01)
})
test('ordinary movement flies, and only an overheated robot walks',()=>{
  const go=(speed,extra={},n=40,stance=new Stance(rig))=>{
    for(let i=0;i<n;i++)stance.update({...still,...extra,z:speed*i/60},0,50,1/60)
    return stance
  }
  const fly=go(12),dash=go(28,{state:'BoostDash'}),hot=go(7.8,{state:'OverheatShutdown'})
  assert.equal(fly.mode,'idle');assert.ok(fly.hover>.95)
  assert.ok(fly.leanX>.1&&fly.leanX<dash.leanX,'a boost leans further')
  assert.ok(dash.glide>fly.glide+.9)
  assert.equal(hot.mode,'walk');assert.ok(hot.hover<.01)
  assert.ok(go(12,{attack:{melee:false,age:2,travel:6,windup:3}}).hover>.95,'shooting keeps it in the air')
  for(const extra of [{},{state:'ShieldGuard'},{state:'LandingVent'},{stun:30}])assert.ok(go(0,extra,60,go(12)).hover<.01)
  assert.ok(go(12,{state:'Airborne',y:5}).hover<.01,'a real fall keeps its own height')
})
test('the snapshot tells the view who is attacking whom',()=>{
  const core=new CombatCore(config,{distance:60})
  core.tick({pressed:['fire']})
  const {unit,enemy}=core.snapshot()
  assert.equal(unit.attack.melee,false)
  assert.equal(unit.target,1)
  assert.equal(enemy.attack,null)
  for(let i=0;i<20;i++)core.tick({})
  assert.equal(core.snapshot().shots[0].target,1)
})
test('the robot body accepts the combat pose without a weapon',()=>{
  const actor=baseUnit(createBaseRobotRig()),stance=new Stance(actor.rig)
  actor.brace=(a,m)=>decorate(a.rig,m,stance)
  for(const state of states)for(let i=0;i<8;i++){
    stance.update({...still,...state},0,5,1/60)
    actor.apply(stance.mode,stance.t,1/60)
  }
  for(const mesh of actor.mounts.values())assert.ok(mesh.matrix.elements.every(Number.isFinite))
})
test('every element the duel screen looks up exists in its page',()=>{
  const page=fs.readFileSync(new URL('../dist/v2/duel/index.html',import.meta.url),'utf8')
  const code=['app','hud'].map(f=>fs.readFileSync(new URL('../dist/v2/duel/'+f+'.js',import.meta.url),'utf8')).join('\n')
  for(const [,id] of code.matchAll(/\$\('([\w-]+)'\)/g))assert.ok(page.includes('id="'+id+'"'),id)
})
