import test from 'node:test'
import assert from 'node:assert/strict'
import {bodyFixture} from './equipment/bodies.js'
import {measure} from './equipment/body-study.mjs'

for(const [i,name] of [[0,'날개 없는 기체'],[1,'가운데 긴 치마'],[4,'짧은 다리와 큰 머리']]){
  test(name+'에서 발을 따라 고관절을 찾는다',()=>{
    const row=measure(bodyFixture(i))
    assert.deepEqual(row.missing,[])
    for(const s of ['R','L'])assert.ok(row.errors['thigh'+s]<.035)
    if(i===0)assert.equal(row.falseWing,0)
  })
}
