import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Box3} from '../dist/t.js'
import {baseUnit} from '../dist/v2/play/unit.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {defaults,keys,dimensions,shapedRobot} from '../dist/v2/fit/shape.js'
import {fitRatios} from '../dist/v2/fit/fit.js'
import {fitViews} from '../dist/v2/fit/photos.js'
import {status} from '../dist/v2/fit/result.js'
import {specimens,photos,metrics} from './fit/synthetic.js'

test('정답 윤곽과 카메라만으로 조정용 기체를 맞춘다',()=>{
  const truth=specimens(false)[0]
  const result=fitRatios(photos(truth,0))
  const report=metrics([{truth,result}])
  assert.ok(report.pass,JSON.stringify(report))
  for(const key of keys){
    const [,min,max]=dimensions[key]
    if(result.reasons[key])assert.equal(result.values[key],1)
    else assert.ok(result.values[key]>min&&result.values[key]<max)
  }
})

test('단위 높이와 좌우 대칭, 부품 치수 및 기본값 복귀',()=>{
  const {rig:base}=createBaseRobotRig()
  for(const ratios of specimens(false)){
    const {rig,parts}=shapedRobot(ratios)
    const bounds=new Box3()
    for(const group of Object.values(parts))bounds.expandByObject(group,true)
    assert.ok(Math.abs(bounds.min.y+1)<1e-6&&Math.abs(bounds.max.y-1)<1e-6)
    for(const [from,to] of [['arm','fore'],['fore','hand'],['thigh','shin'],['shin','foot']]){
      for(const s of ['R','L']){
        const length=pins=>new Vector3(...pins[from+s]).distanceTo(new Vector3(...pins[to+s]))
        assert.ok(Math.abs(length(rig.pins)/length(base.pins)-ratios[from])<1e-8)
      }
    }
    for(const [key,id] of [['shoulder','arm'],['hip','thigh']]){
      assert.equal(rig.pins[id+'R'][0],-rig.pins[id+'L'][0])
      assert.ok(Math.abs(rig.pins[id+'L'][0]/base.pins[id+'L'][0]-ratios[key])<1e-8)
    }
  }
  const {rig}=shapedRobot({head:NaN,arm:8,foot:-1})
  for(const key of Object.keys(base.pins)){
    assert.ok(new Vector3(...rig.pins[key]).distanceTo(new Vector3(...base.pins[key]))<1e-8)
  }
})

test('정렬 실패와 빈 사진은 전체를 기본으로 돌려 전투에 진입할 수 있다',()=>{
  const blank={width:24,height:24,mask:new Uint8Array(576),focal:1}
  for(const views of [[],Array(9).fill(blank)]){
    const result=fitViews(views)
    assert.deepEqual(result.values,defaults)
    assert.deepEqual(Object.keys(result.reasons),keys)
    assert.ok(result.cause)
    assert.equal(status(result),'사진에서 비율을 확인하지 못해 기본 기체로 준비했습니다.')
    const unit=baseUnit(shapedRobot(result.values))
    assert.ok(unit.triangles>0)
    unit.apply('kick',.5)
  }
  assert.match(fitViews(Array(9).fill(blank)).cause,/1번/)
  assert.equal(status({reasons:{}}),'사진에 맞춰 비율을 조절했습니다.')
  assert.equal(status({reasons:{armWidth:'윤곽 부족',foot:'범위 끝'}}),
    '발 크기, 위팔 굵기는 사진에서 확인하기 어려워 기본 비율을 썼습니다.')
})
