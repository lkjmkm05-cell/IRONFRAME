import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {slots,place,reverse,overall,blockers,compact,merge} from '../dist/v2/auto/session.js'
import {partition} from '../dist/v2/rig-trial/partition.js'

const file=name=>({name})
const names=list=>list.map(f=>f?.name??null)
const nine=Array.from({length:9},(_,i)=>file(i+1+'.jpg'))

test('nine photos are ordered by shot number and replace the previous set',()=>{
  const shots=[10,2,9,3,4,5,6,7,8].map(i=>file('IMG_'+i+'.jpg'))
  const {photos,ignored}=place(nine,shots)
  assert.deepEqual(names(photos),[2,3,4,5,6,7,8,9,10].map(i=>'IMG_'+i+'.jpg'))
  assert.equal(ignored,0)
  assert.equal(place([],[...nine,file('91.jpg'),file('92.jpg')]).ignored,2)
})

test('smaller batches fill gaps and a chosen slot is replaced alone',()=>{
  const partial=place([],[file('b.jpg'),file('a.jpg')]).photos
  assert.deepEqual(names(partial).slice(0,3),['a.jpg','b.jpg',null])
  const third=place(partial,[file('top.jpg')],8).photos
  assert.deepEqual(names(third),['a.jpg','b.jpg',null,null,null,null,null,null,'top.jpg'])
  assert.deepEqual(names(place(third,[file('c.jpg')]).photos).slice(2,4),['c.jpg',null])
  assert.deepEqual(names(partial).at(-1),null)
  assert.deepEqual(place(nine,[],2).photos,nine)
  assert.equal(place(nine,[file('extra.jpg')]).ignored,1)
})

test('reversing the walk keeps the front and overhead photos',()=>{
  assert.deepEqual(names(reverse(nine)),[1,8,7,6,5,4,3,2,9].map(i=>i+'.jpg'))
  assert.deepEqual(reverse(reverse(nine)),nine)
  assert.equal(slots.length,9)
})

test('progress never moves backwards and covers every stage the worker reports',()=>{
  const source=fs.readFileSync(new URL('../dist/v2/auto9/recover.js',import.meta.url),'utf8')
  const stages=[...source.matchAll(/progress\?\.\('([^']+)'/g)].map(m=>m[1])
  assert.ok(stages.length>=7)
  for(const stage of stages)assert.ok(overall(0,stage,1)>0,stage)
  let value=0
  for(const [stage,fraction] of [['누끼',.9],['정렬',0],['정렬',1],['정렬 검사',0],['윤곽 교차',.5],['재정렬',.1],['메시',.5],['색상 투영',.75],['?',1]]){
    const next=overall(value,stage,fraction)
    assert.ok(next>=value&&next<1)
    value=next
  }
})

const keys=['root','chest','wingR','thighR','shinR','footR','thighL','shinL','footL']
const rig=()=>({keys:keys.slice(),stride:.3,pins:{},covers:{thighR:[1,1,1],wingR:[1,1,1]}})

test('combat needs both legs and a reachable stride, but not wings',()=>{
  const labels=Uint8Array.from([0,1,3,4,5,6,7,8])
  assert.deepEqual(blockers(rig(),labels),{missing:[],stride:false})
  assert.deepEqual(blockers(rig(),labels.filter(i=>i!==4)).missing,['shinR'])
  assert.equal(blockers({...rig(),stride:0},labels).stride,true)
})

test('empty parts and their covers are removed without relabelling any triangle',()=>{
  const source=rig(),labels=Uint8Array.from([8,0,1,3,4,5,6,7])
  const packed=new Float32Array(labels.length*24).map((_,i)=>i)
  assert.throws(()=>partition(packed,labels,source.keys),/wingR/)
  const next=compact(source,labels)
  assert.ok(next.labels instanceof Uint8Array)
  assert.deepEqual([...next.labels].map(i=>next.rig.keys[i]),[...labels].map(i=>keys[i]))
  assert.deepEqual(Object.keys(next.rig.covers),['thighR'])
  assert.equal(partition(packed,next.labels,next.rig.keys).length,8)
  assert.deepEqual(source,rig())
})

test('repeated photo warnings share one line and general warnings stay intact',()=>{
  assert.deepEqual(merge(['전체 안내','1번 초점거리 없음','2번 윤곽 차이','3번 초점거리 없음']),
    ['전체 안내','1·3번 초점거리 없음','2번 윤곽 차이'])
})
