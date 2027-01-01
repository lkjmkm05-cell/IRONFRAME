import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Box3} from '../dist/t.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {pose as photo} from '../dist/v2/artic/motion.js'
import {pose as base} from '../dist/v2/play/pose.js'
import {Match} from '../dist/v2/play/match.js'
import {baseUnit} from '../dist/v2/play/unit.js'
import {equipment} from '../dist/v2/equipment/mount.js'
import {equipBlade} from '../dist/v2/equipment/blade.js'
import {sample} from '../dist/v2/equipment/models.js'
import {weapons,preview} from '../dist/v2/equipment/melee.js'
import {fit} from '../dist/v2/artic/fit.js'
import {bodyFixture} from './equipment/bodies.js'

const V=(...p)=>new Vector3(...p)
const saber=weapons.saber
const near=(a,b,label)=>assert.ok(a.distanceTo(b)<1e-6,label)
const robot=createBaseRobotRig()

test('빔 세이버 · 양 방향 각각 64시점에서 한 손 파지, 팔 길이, 지지발, 수평 궤적과 연계 확인',async()=>{
  const boxes=['root','chest','head','thighR','thighL','foreL','handL'].map(id=>[id,new Box3().setFromObject(robot.parts[id])])
  for(let k=-1;k<7;k++){
    const body=k<0?robot.rig:fit(bodyFixture(k).packed).rig
    const solve=k<0?base:photo
    const actor=baseUnit(createBaseRobotRig())
    actor.rig=body
    const sword=await equipment(actor,sample('blade','saber'))
    sword.attach();equipBlade(actor,sword)
    function frame(state){
      const {matrices:m}=solve(body,'idle',0)
      actor.blade.apply(m,state,'punch',state.age/saber.duration)
      return m
    }
    const bind=id=>V(...body.pins[id])
    const first=frame({move:'ready',side:-1,age:0})
    for(const side of [-1,1]){
      let start,last
      for(let i=0;i<64;i++){
        const age=i/63*saber.duration
        const m=frame({move:'attack',side,age})
        const at=(key,parent=key)=>bind(key).applyMatrix4(m[parent])
        for(const mat of Object.values(m)){
          assert.ok(mat.elements.every(Number.isFinite))
          assert.ok(Math.abs(mat.determinant()-1)<1e-7)
        }
        for(const s of ['L','R']){
          const a='arm'+s,b='fore'+s,c='hand'+s
          near(at(a),at(a,'chest'),'어깨')
          near(at(b),at(b,a),'팔꿈치')
          near(at(c),at(c,b),'손목')
          for(const [u,v] of [[a,b],[b,c]])assert.ok(Math.abs(at(u).distanceTo(at(v))-bind(u).distanceTo(bind(v)))<1e-6)
          near(at('foot'+s),bind('foot'+s).applyMatrix4(first['foot'+s]),'지지발')
        }
        const world=m.handR.clone().multiply(sword.mesh.matrix)
        const grip=V(.112-.5,0,0).applyMatrix4(world)
        const palm=bind('handR').addScaledVector(V(-.0055,-.042,.0165),body.height).applyMatrix4(m.handR)
        near(grip,palm,'오른손')
        assert.ok(at('handL').distanceTo(grip)>.08*body.height)
        const tip=V(.5,0,0).applyMatrix4(world)
        if(age>=.12&&age<=.24){
          start??=tip
          assert.ok(Math.abs(tip.y-start.y)<.015*body.height,'수평')
          if(last)assert.ok(side*(tip.x-last.x)<0,'방향')
          last=tip
        }
        if(k<0)for(const [id,box] of boxes){
          const local=m[id].clone().invert().multiply(world)
          for(let j=0;j<=32;j++)assert.ok(!box.containsPoint(V(j/32-.5,0,0).applyMatrix4(local)),id)
        }
        if(i===63){
          const next=frame({move:'attack',side:-side,age:0})
          for(const id in m)assert.ok(m[id].elements.every((v,j)=>Math.abs(v-next[id].elements[j])<1e-6),id)
        }
      }
      assert.ok(side*(start.x-last.x)>body.height)
    }
  }
})

function match(){
  const game=new Match(robot.rig,()=>.5,{melee:'saber',sheath:true})
  game.foes=[]
  return game
}
test('빔 세이버 · 사거리와 좌우 부채꼴 안의 모든 적에게 한 번씩 피해와 밀어내기 적용',()=>{
  const game=match(),{reach:r,halfAngle:a}=saber
  const foe=(angle,d)=>({x:Math.sin(angle)*d,z:-Math.cos(angle)*d,hp:3})
  game.foes=[foe(-a+.001,r-.001),foe(0,r),foe(a-.001,r-.001),foe(0,r+.001),foe(a+.001,3),foe(-a-.001,3)]
  game.impact('melee')
  assert.deepEqual(game.foes.map(f=>f.hp),[1,1,1,3,3,3])
  assert.ok(Math.abs(game.foes[1].z+r+.6)<1e-6)
})
test('빔 세이버 · J 유지와 연타 모두 27프레임마다 방향을 바꾸고 11프레임에 한 번만 판정',()=>{
  for(const held of [true,false]){
    const g=match(),hits=[]
    assert.equal(g.sheath,false)
    for(let f=1;f<=81;f++){
      if(!held&&(f===1||f%27===22))g.request('punch')
      const events=g.step(1/60,held?{attack:'punch'}:{})
      for(const e of events)if(e.kind==='saber')hits.push([f,g.arms().melee.side])
      const state=g.arms().melee,p=preview(saber,'punch',f/60,false)
      assert.equal(state.side,p.side)
      assert.ok(Math.abs((state.age??0)-p.age)<1e-6)
      assert.deepEqual(preview(saber,'punch',f/60,false),p)
    }
    assert.deepEqual(hits,[[11,-1],[38,1],[65,-1]])
  }
})
test('빔 세이버 · 발차기와 막기는 베기 방향에 영향을 주지 않는다',()=>{
  const g=match()
  g.shield=true
  g.request('kick')
  for(let f=0;f<60;f++)g.step(1/60,{block:true})
  assert.equal(g.arms().melee.side,-1)
  assert.equal(g.guard,1)
})
