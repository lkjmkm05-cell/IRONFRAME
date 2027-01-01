import test from 'node:test'
import assert from 'node:assert/strict'
import {fit,classify} from '../dist/v2/artic/fit.js'
import {walkable} from '../dist/v2/artic/stride.js'
import {doubts} from '../dist/v2/artic/doubt.js'
import {mend,drop,ordered} from '../dist/v2/artic/mend.js'
import {corrections} from '../dist/v2/artic/correct.js'
import {blockers,compact,complete} from '../dist/v2/auto/session.js'
import {bodyFixture,forms} from './equipment/bodies.js'

const attached=forms.indexOf('몸에 붙인 팔'),limbs=['arm','fore','hand','thigh','shin','foot'].flatMap(k=>[k+'R',k+'L'])
const made=(index,evaluation)=>{
  const body=bodyFixture(index,evaluation),{rig,labels}=fit(body.packed)
  Object.assign(rig,walkable(rig))
  return {...body,rig,labels}
}
const error=(pins,truth,height)=>Math.max(...limbs.map(k=>Math.hypot(...pins[k].map((v,i)=>v-truth[k][i]))/height))
// 정답이 팔인 면 가운데 제 파츠로 나뉜 비율.
const arms=(rig,labels,ids)=>{
  let hit=0,all=0
  ids.forEach((k,f)=>{if(/^(arm|fore|hand)/.test(k)){all++;hit+=rig.keys[labels[f]]===k}})
  return hit/all
}
const bodies=[false,true].flatMap(e=>forms.map((form,i)=>({form,e,...made(i,e)})))

test('관절이 맞은 체형에는 묻지 않고, 팔을 잘못 찾은 체형에는 그 손을 묻는다',()=>{
  for(const {form,packed,rig,pins,height} of bodies){
    const keys=doubts(packed,rig).map(d=>d.key)
    if(form===forms[attached])assert.ok(keys.includes('handR')&&keys.includes('handL'),form)
    else{
      assert.deepEqual(keys,[],form)
      assert.ok(error(rig.pins,pins,height)<.06,form)
    }
    assert.ok(keys.length<=4)
  }
})
test('물은 곳에 답하면 팔꿈치가 따라오고 짧게 잘린 팔 영역도 손끝까지 늘어난다',()=>{
  for(const {form,packed,rig,labels,pins,ids,height} of bodies.filter(b=>b.form===forms[attached])){
    let next=rig.pins
    for(const s of ['R','L'])next=drop(packed,rig,next,'hand'+s,pins['hand'+s])
    assert.ok(ordered(next))
    assert.ok(Math.abs(next.foreR[1]-pins.foreR[1])<.03*height,form)
    const fixed=mend(packed,rig,next),before=arms(rig,labels,ids),after=arms(fixed,classify(packed,fixed),ids)
    assert.ok(before<.4&&after>.75,form+' '+before+' → '+after)
    // 핀만 옮기던 예전 방식으로는 팔이 늘어나지 않는다.
    const only={...rig,pins:next}
    assert.ok(arms(only,classify(packed,only),ids)<.5)
  }
})
test('고치기는 원본을 바꾸지 않고, 되돌리면 처음과 같다',()=>{
  const {packed,rig,labels}=bodies[0],copy=structuredClone(rig)
  const saved={...compact(rig,labels),packed},fix=corrections(saved)
  const same=fix.output()
  assert.deepEqual([...same.labels].map(i=>same.rig.keys[i]),[...labels].map(i=>rig.keys[i]))
  const [x,y]=fix.pins.handL
  assert.equal(fix.move('handL',[x+.02*rig.height,y-.05*rig.height]),true)
  assert.ok(fix.changed()&&fix.pins.foreL[1]<rig.pins.foreL[1])
  // 어깨보다 높은 손목은 받지 않는다.
  assert.equal(fix.move('handL',[x,rig.pins.armL[1]+.1*rig.height]),false)
  fix.undo()
  assert.equal(fix.changed(),false)
  assert.equal(fix.canUndo,false)
  assert.deepEqual(rig,copy)
  assert.deepEqual(fix.pins,rig.pins)
})
test('저장한 로봇을 열어 고쳐도 칠한 면과 걸을 수 있는 다리가 남고, 답한 곳은 다시 묻지 않는다',()=>{
  const {packed,rig,labels}=bodies[attached],part=rig.keys.indexOf('head')
  const painted=[...labels].findIndex(i=>rig.keys[i]==='chest')
  labels[painted]=part
  const saved=structuredClone({...compact(rig,labels),packed,manual:new Set([painted])}),fix=corrections(saved)
  const asked=fix.doubts().map(d=>d.key)
  assert.ok(asked.length)
  for(const key of asked){fix.move(key,bodies[attached].pins[key]);fix.confirm(key)}
  const out=fix.output(),all=blockers(out.rig,out.labels)
  assert.deepEqual(all,{missing:[],stride:false})
  assert.equal(out.rig.keys[out.labels[painted]],'head')
  assert.deepEqual([...out.manual],[painted])
  assert.deepEqual(corrections(structuredClone(out)).doubts(),[])
  labels[painted]=rig.keys.indexOf('chest')
})
test('저장할 때 뺀 빈 파츠를 되살려도 면의 이름은 그대로다',()=>{
  const {rig,labels}=bodies[0],small=compact(rig,labels),full=complete(small.rig,small.labels)
  assert.ok(small.rig.keys.length<full.rig.keys.length)
  for(const key of rig.keys)assert.ok(full.rig.keys.includes(key))
  assert.deepEqual([...full.labels].map(i=>full.rig.keys[i]),[...labels].map(i=>rig.keys[i]))
})
