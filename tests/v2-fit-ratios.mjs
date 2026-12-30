import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Box3,Matrix4} from '../dist/t.js'
import {baseUnit} from '../dist/v2/play/unit.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {defaults,keys,dimensions,shapedRobot} from '../dist/v2/fit/shape.js'
import {fitRatios} from '../dist/v2/fit/fit.js'
import {fitViews} from '../dist/v2/fit/photos.js'
import {reverse} from '../dist/v2/auto/session.js'
import {completeForeground} from '../dist/v2/fit/foreground.js'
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
    '발 크기는 맞춘 값이 조절할 수 있는 범위의 끝에 닿아 기본 비율을 썼습니다.\n'+
    '위팔 굵기는 사진에서 확인하기 어려워 기본 비율을 썼습니다.')
})

test('기본 유지 사유별로 문장을 나누고 마지막 치수에 맞춰 조사를 쓴다',()=>{
  const reasons={arm:'사진별 편차',shoulder:'윤곽 부족',hip:'범위 끝',foot:'윤곽 개선 없음'}
  assert.equal(status({reasons}),[
    '골반 폭은 맞춘 값이 조절할 수 있는 범위의 끝에 닿아 기본 비율을 썼습니다.',
    '위팔 길이, 어깨 폭은 사진에서 확인하기 어려워 기본 비율을 썼습니다.',
    '발 크기는 기본 비율과 차이가 뚜렷하지 않아 그대로 두었습니다.'
  ].join('\n'))
  assert.equal(status({reasons:{chest:'윤곽 개선 없음'}}),
    '몸통 폭은 기본 비율과 차이가 뚜렷하지 않아 그대로 두었습니다.')
})

function capture(...damaged){
  const truth=specimens(false)[0]
  const views=photos(truth,0).map(({width,height,focal,mask},i)=>{
    // 좌우 전경이 잘려 중심부만 남았지만 빈 마스크도, 미리 실패로 표기한 사진도 아니다.
    if(damaged.includes(i+1)){
      for(let j=0;j<mask.length;j++)if(Math.abs(j%width-width/2)>width*.045)mask[j]=0
    }
    return {width,height,focal,mask}
  })
  return {truth,views}
}

test('2~8번을 거꾸로 찍으면 순서를 안내하고 모든 치수를 기본으로 돌린다',()=>{
  const {views}=capture()
  const result=fitViews(reverse(views))
  assert.deepEqual(result.values,defaults)
  assert.deepEqual(Object.keys(result.reasons),keys)
  assert.match(result.cause,/반대 방향.*2~8번 순서/)
})

test('5번의 전경이 크게 잘리면 8장으로 다시 정렬하고 제외한 번호를 알린다',()=>{
  const {views,truth}=capture(5)
  const result=fitViews(views)
  assert.match(result.cause,/5번 사진을 제외/)
  const report=metrics([{truth,result}])
  assert.ok(report.pass,JSON.stringify(report))
})

test('두 장의 윤곽이 크게 잘리면 기본 기체를 유지한다',()=>{
  const result=fitViews(capture(1,5).views)
  assert.deepEqual(result.values,defaults)
  assert.deepEqual(Object.keys(result.reasons),keys)
  assert.ok(result.cause)
})

test('단색 배경에서 AI 전경과 연결된 영역만 보완한다',()=>{
  const width=60,height=60,mask=new Uint8Array(width*height)
  const rgba=new Uint8ClampedArray(mask.length*4).fill(50)
  for(let y=20;y<40;y++)for(let x=15;x<45;x++){
    const j=y*width+x
    rgba[4*j]=180
    if(x<32)mask[j]=1
  }
  const island=12*width+12
  rgba[4*island]=180
  const view={width,height,mask,rgba}
  const filled=completeForeground(view).mask
  assert.equal(filled.reduce((n,b)=>n+b),600)
  assert.equal(filled[island],0)
  assert.equal(mask.reduce((n,b)=>n+b),340)
  for(let x=10;x<50;x++)rgba[4*x]=200
  assert.equal(completeForeground(view).mask,mask)
})

function overhead(index,portrait){
  const truth=specimens(false)[index],views=photos(truth,index,{portrait})
  return {truth,views}
}

test('윗면 카메라가 몇 도 틀어져도 몸통 폭이 오차를 흡수하지 않는다',()=>{
  const {truth,views}=overhead(4,true)
  const tilt=new Matrix4().makeRotationX(4*Math.PI/180)
  views[8].matrix=new Matrix4().fromArray(views[8].matrix).multiply(tilt).elements
  const before=views.map(v=>[...v.matrix])
  const result=fitRatios(views)
  assert.equal(result.reasons.chest,undefined)
  assert.ok(Math.abs(result.values.chest/truth.chest-1)<.02,'몸통 폭 '+result.values.chest+' 정답 '+truth.chest)
  assert.ok(metrics([{truth,result}]).pass)
  assert.deepEqual(views.map(v=>[...v.matrix]),before)
})

test('윗면 사진이 빠지면 둘레 사진의 카메라를 옮기지 않고 나머지로 맞춘다',()=>{
  const {truth,views}=overhead(0,false)
  const report=metrics([{truth,result:fitRatios(views.slice(0,8))}])
  assert.ok(report.pass,JSON.stringify(report))
})
