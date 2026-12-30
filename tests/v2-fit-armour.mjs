import test from 'node:test'
import assert from 'node:assert/strict'
import {inspect,extremes} from './fit/armour.js'

test('기본 기체와 비율 양 끝·혼합 조합의 실제 장갑 접촉과 관절 운동',()=>{
  const base=inspect({})
  assert.deepEqual(base.gaps,[])
  for(const [i,ratios] of extremes().entries()){
    const {peaks,gaps}=inspect(ratios)
    assert.deepEqual(gaps,[],'형상 분리 '+i+' '+gaps.join(', '))
    for(const [pair,depth] of Object.entries(peaks)){
      const extra=depth-(base.peaks[pair]??0)
      assert.ok(extra<=.02,'조합 '+i+' '+pair+' 추가 겹침 '+extra)
    }
  }
})
