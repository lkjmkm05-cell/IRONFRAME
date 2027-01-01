import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../dist/t.js'
import {Match,attacks} from '../dist/v2/play/match.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {pose} from '../dist/v2/artic/motion.js'
import {brace} from '../dist/v2/equipment/mount.js'

const {rig}=createBaseRobotRig()
const match=(gear,foes=[{x:0,z:-9}])=>{
  const g=new Match(rig,()=>.5,gear)
  g.foes=foes.map((f,i)=>({id:i,hp:3,t:99,flash:0,...f}))
  return g
}
const run=(g,seconds,input={})=>{
  const list=[]
  for(let t=0;t<seconds&&!g.result;t+=1/60)list.push(...g.step(1/60,input).map(e=>({...e})))
  return list
}
const bolt=(g,x,z)=>{const d=Math.hypot(x,z);g.shots.push({x,z,vx:-9*x/d,vz:-9*z/d,ttl:5})}

test('총은 주먹이 닿지 않는 드론을 맞히고 세 발에 격추한다',()=>{
  const g=match({gun:true}),far=9
  assert.ok(far>attacks.kick.reach)
  const list=run(g,2.2,{attack:'punch'})
  assert.equal(list.filter(e=>e.type==='kill').length,1)
  const shots=list.filter(e=>e.kind==='shot')
  assert.equal(shots.findIndex(e=>e.type==='kill'),2)
  assert.ok(!list.some(e=>e.kind==='punch'||e.type==='miss'))
})
test('한 번 누르면 한 발만 쏘고 팔을 내린다',()=>{
  const g=match({gun:true})
  g.request('punch')
  assert.equal(run(g,2).filter(e=>e.type==='shoot').length,1)
  assert.equal(g.arms().aim,0)
})
test('걸으면서 앞쪽 적을 쏘고, 뒤쪽 적은 돌아선 뒤 쏜다',()=>{
  const g=match({gun:true},[{x:4,z:-9}])
  const list=run(g,.6,{attack:'punch',z:-1})
  assert.ok(list.some(e=>e.type==='shoot'));assert.ok(g.player.z<-1)
  const back=match({gun:true},[{x:0,z:9}])
  assert.ok(run(back,1.5,{attack:'punch'}).some(e=>e.kind==='shot'))
  assert.ok(Math.cos(back.motor.yaw)>.9)
})
test('총이 있어도 발차기를 쓰고, 총이 없으면 주먹은 그대로다',()=>{
  const g=match({gun:true},[{x:0,z:-4}])
  assert.ok(run(g,1,{attack:'kick'}).some(e=>e.kind==='kick'))
  const bare=match({},[{x:0,z:-4}])
  const list=run(bare,1,{attack:'punch'})
  assert.ok(list.some(e=>e.kind==='punch'));assert.ok(!list.some(e=>e.type==='shoot'))
})
test('방패를 들면 정면 탄을 막고 뒤에서 온 탄은 맞는다',()=>{
  const front=match({shield:true});run(front,.3,{block:true});bolt(front,0,-4)
  assert.ok(run(front,1,{block:true}).some(e=>e.type==='block'));assert.equal(front.hp,100)
  const back=match({shield:true});run(back,.3,{block:true});bolt(back,0,4)
  run(back,1,{block:true});assert.equal(back.hp,90)
  for(const [gear,input] of [[{shield:true},{}],[{},{block:true}]]){
    const open=match(gear);run(open,.3,input);bolt(open,0,-4);run(open,1,input);assert.equal(open.hp,90)
  }
})
test('막는 동안 느리게 걷고, 공격하면 방패를 내린다',()=>{
  const a=match({shield:true},[{x:0,z:-20}]),b=match({shield:true},[{x:0,z:-20}])
  run(a,1,{x:1});run(b,1,{x:1,block:true})
  assert.ok(b.player.x<a.player.x*.6&&b.player.x>.5)
  const c=match({shield:true},[{x:0,z:-4}]);run(c,.3,{block:true})
  assert.ok(run(c,.4,{block:true,attack:'punch'}).some(e=>e.kind==='punch'))
})
test('네 발이 함께 맞아도 10기에서 이긴다',()=>{
  const g=match({gun:true},[{x:0,z:-6,hp:1},{x:3,z:-6,hp:1}]);g.kills=9
  for(const f of g.foes)g.bullets.push({x:f.x,z:f.z,vx:0,vz:-24,left:5})
  run(g,.1);assert.equal(g.result,'won')
})
test('겨누면 총구와 아래팔이 앞을 향하고, 막으면 방패 면이 앞을 향한다',()=>{
  for(const mode of ['idle','walk'])for(const t of [0,.3,.6,.9]){
    const m=pose(rig,mode,t).matrices,seen=[]
    const actor={rig,gun:{point:(...a)=>seen.push(a)},shield:true,ready:{aim:1,yaw:.5,recoil:0,block:1}}
    brace(actor,m)
    const pin=(id,part)=>new T.Vector3(...rig.pins[id]).applyMatrix4(m[part])
    const fore=pin('handR','foreR').sub(pin('foreR','foreR')).normalize()
    assert.ok(fore.dot(new T.Vector3(Math.sin(.5),0,Math.cos(.5)))>.95)
    assert.ok(new T.Vector3(1,0,0).transformDirection(m.foreL).z>.95)
    // 관절이 떨어지지 않는다.
    for(const s of ['R','L'])for(const [id,a,b] of [['fore'+s,'arm'+s,'fore'+s],['hand'+s,'fore'+s,'hand'+s]])
      assert.ok(pin(id,a).distanceTo(pin(id,b))<1e-6)
    assert.equal(seen[0][1],1)
  }
})
