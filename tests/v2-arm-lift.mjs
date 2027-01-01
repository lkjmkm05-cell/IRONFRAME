import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../dist/t.js'
import {bodyFixture} from './equipment/bodies.js'
import {fit} from '../dist/v2/artic/fit.js'
import {cutParts} from '../dist/v2/artic/cut.js'
import {stray} from '../dist/v2/artic/stray.js'
import {aimed,mountTransform} from '../dist/v2/equipment/mount.js'

// 팔꿈치 높이에서 팔과 몸통 사이를 얇은 덩이로 메운 기체.
function bridged(at){
  const body=bodyFixture(0),before=fit(body.packed),h=body.height,{pins}=before.rig,extra=[]
  for(const s of ['R','L']){
    const g=new T.BoxGeometry(Math.abs(pins['fore'+s][0]-pins.root[0]),.022*h,.05*h).toNonIndexed()
    g.translate((pins['fore'+s][0]+pins.root[0])/2,pins['fore'+s][1]+at*h,pins['fore'+s][2])
    extra.push(...g.attributes.position.array)
  }
  const old=body.ids.length,packed=new Float32Array((old+extra.length/9)*24)
  packed.set(body.packed.subarray(0,old*9));packed.set(extra,old*9)
  return {before,packed,h}
}

test('팔꿈치가 몸에 닿아도 어깨까지 팔로 잇는다',()=>{
  for(const at of [0,.02]){
    const {before,packed,h}=bridged(at),{rig}=fit(packed)
    for(const id of ['armR','armL','foreR','foreL'])
      assert.ok(Math.abs(rig.pins[id][1]-before.rig.pins[id][1])<.03*h,`${at} ${id} ${rig.pins[id][1]/h} ${before.rig.pins[id][1]/h}`)
  }
})

test('팔과 이어지지 않은 부스러기만 골라낸다',()=>{
  const arm=[[0,1,2],[2,1,3],[3,4,2]],scrap=[[8,9,10],[10,9,11]]
  const faces=[...scrap.slice(0,1),...arm,...scrap.slice(1)].map(ids=>({ids}))
  assert.deepEqual([...stray(faces)].sort(),[0,4])
  assert.equal(stray(arm.map(ids=>({ids}))).size,0)
  assert.equal(stray([]).size,0)
})

test('어깨 장갑 아래의 팔 윗면은 둥글게 막힌다',()=>{
  const {packed,height:h}=bodyFixture(0),{rig,labels}=fit(packed),parts=cutParts(packed,labels,rig)
  for(const s of ['R','L']){
    const arm=rig.pins['arm'+s][1],top=arm-.22*(arm-rig.pins['fore'+s][1])
    const high=Math.max(...parts.find(p=>p.id==='arm'+s).cap.map(v=>v.p.y))
    assert.ok(high>top+.003*h,`${s} ${high} ${top}`)
  }
})

test('총을 늘어뜨려 들어도 겨눌 때는 총구가 앞을 향한다',()=>{
  const {rig}=fit(bodyFixture(0).packed),ahead=(adjust,amount)=>{
    const item={type:'gun',mesh:{box:{w:300,h:100}},adjust:aimed({u:.3,v:.6,scale:1,flip:false,turn:false,...adjust},amount)}
    return new T.Vector3(1,0,0).transformDirection(mountTransform(item,rig,'handR'))
  }
  for(const angle of [-120,-80,-20,0,45,90]){
    const held=ahead({angle},0),fire=ahead({angle},1)
    assert.ok(fire.z>.999,`${angle} ${fire.toArray()}`)
    assert.ok(Math.abs(held.z-Math.cos(angle*Math.PI/180))<1e-6,`${angle} ${held.toArray()}`)
  }
  // 반 바퀴 돌려 총구를 앞에 둔 총은 다시 뒤집지 않는다.
  for(const angle of [-180,-170,160,180])assert.equal(Math.abs(aimed({angle},1).angle),180)
  assert.equal(aimed({angle:-80},.5).angle,-40)
})
