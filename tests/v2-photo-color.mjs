import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Group,Mesh,PlaneGeometry} from '../dist/t.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {camera} from '../dist/v2/auto9/orbit.js'
import {defaults,shapedRobot} from '../dist/v2/fit/shape.js'
import {fitViews,withColors} from '../dist/v2/fit/photos.js'
import {estimateRatios} from '../dist/v2/fit/fit.js'
import {plates,observe,combine,photoColors} from '../dist/v2/fit/color.js'
import {paintRobot} from '../dist/v2/fit/paint.js'
import {colorStatus} from '../dist/v2/fit/result.js'
import {photos,specimens} from './fit/synthetic.js'
import {deltaE00} from './fit/color-metric.js'

test('96개 장갑판을 기본·변형 기체에 같은 순서로 연결하고 좌우 짝을 구분한다',()=>{
  const a=plates(createBaseRobotRig().parts)
  const b=plates(shapedRobot(specimens(false)[1]).parts)
  assert.equal(a.length,96)
  assert.equal(new Set(a.map(m=>m.key)).size,96)
  assert.deepEqual(a.map(m=>[m.key,m.name,m.peer]),b.map(m=>[m.key,m.name,m.peer]))
  for(const row of a){
    assert.ok(row.key)
    if(!row.peer)continue
    const other=a.find(m=>m.key===row.peer)
    assert.equal(other.peer,row.key)
    assert.equal(other.name,row.name)
    assert.notEqual(other,row)
  }
  assert.equal(a.filter(m=>m.name==='waist-ring'&&!m.peer).length,3)
  assert.equal(a.filter(m=>m.name==='radiator-fin'&&m.peer).length,4)
})

test('공유 재질을 분리해 전환하고 기본 기체와 나머지 판을 보존한다',()=>{
  const {parts}=createBaseRobotRig()
  const [a,b]=parts.root.children.filter(m=>m.name==='waist-ring')
  const base=a.material
  assert.equal(base,b.material)
  const key=a.userData.plate
  const paint=paintRobot(parts,{[key]:{hex:0xd02154}})
  assert.equal(paint.count,1)
  assert.equal(paint.total,96)
  const clone=a.material
  assert.notEqual(clone,base)
  assert.equal(clone.color.getHex(),0xd02154)
  assert.equal(clone.metalness,.36)
  assert.equal(clone.roughness,.54)
  paint.select(false)
  assert.equal(clone.color.getHex(),base.color.getHex())
  paint.select(true)
  assert.equal(a.material,clone)
  assert.equal(clone.color.getHex(),0xd02154)
  assert.equal(b.material,base)
  const other=createBaseRobotRig().parts.root.children.find(m=>m.userData.plate===key)
  assert.equal(b.material.color.getHex(),other.material.color.getHex())
})

test('밝기는 사진 색에만 적용하고 밝은 판도 색상을 유지한다',()=>{
  const {parts}=createBaseRobotRig()
  const [a,b]=parts.root.children,base=b.material.color.getHex()
  const paint=paintRobot(parts,{[a.userData.plate]:{hex:0xc03020}})
  const photo=a.material.color.clone()
  paint.select(true,.5)
  assert.ok(Math.abs(a.material.color.r/photo.r-Math.SQRT2)<1e-9)
  paint.select(true,2)
  const {r,g,b:blue}=a.material.color
  assert.ok(Math.abs(r-1)<1e-9)
  assert.ok(Math.abs(g/r-photo.g/photo.r)<1e-9&&Math.abs(blue/r-photo.b/photo.r)<1e-9)
  assert.equal(b.material.color.getHex(),base)
  // 옮긴 뒤 0으로 되돌리면 오차가 쌓이지 않고 처음 색이 된다.
  paint.select(true,0)
  assert.equal(a.material.color.getHex(),0xc03020)
  paint.select(false,2)
  assert.equal(a.material.color.getHex(),createBaseRobotRig().parts.root.children[0].material.color.getHex())
})

test('앞판의 넓은 도색만 남기고 뒷판과 전경 밖의 녹색을 제외한다',()=>{
  const part=new Group(),matrices={part:new Matrix4()}
  for(const [i,z] of [.1,0].entries()){
    const plate=new Mesh(new PlaneGeometry(.8,.8))
    plate.position.z=z
    plate.userData.plate='p'+i
    part.add(plate)
  }
  const width=128,height=128
  const {matrix}=camera([0,0,Math.log(.7),0,0,0],1,width,height)
  const rgba=new Uint8ClampedArray(width*height*4),mask=new Uint8Array(width*height)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const k=y*width+x
    mask[k]=Number(x>=38&&x<90&&y>=38&&y<90)
    rgba.set(!mask[k]||x===38||y===38?[0,255,0,255]:x<71?[180,10,20,255]:[0,0,230,255],4*k)
  }
  const image={matrix,width,height,mask,rgba}
  const list=plates({part}),row=observe(list,matrices,image)
  assert.deepEqual(row[0].color,[180,10,20])
  assert.equal(row[1].color,null)
  const colors=photoColors({parts:{part},matrices,images:[image,image]})
  assert.ok(colors.p0.hex>>16>=180)
  assert.ok((colors.p0.hex&255)<30)
  assert.equal(colors.p1,undefined)
})

const pair=[{key:'left',peer:'right'},{key:'right',peer:'left'}]
const seen=(color,area=60)=>({color,area,support:area})
const red=seen([184,20,14]),blue=seen([15,22,196]),hidden=seen(null,0)
test('비대칭 도색, 한쪽만 확인한 경우와 둘 다 안 보이는 경우를 구분한다',()=>{
  const both=combine(pair,[[red,blue],[red,blue]])
  assert.notEqual(both.left.hex,both.right.hex)
  const one=combine(pair,[[red,hidden],[red,hidden]])
  assert.equal(one.left.hex,one.right.hex)
  assert.equal(one.right.source,'mirror')
  assert.deepEqual(combine(pair,[[hidden,hidden],[hidden,hidden]]),{})
  assert.deepEqual(combine(pair,[[red,hidden],[blue,hidden]]),{})
  assert.deepEqual(combine(pair,[[red,hidden]]),{})
  assert.equal(combine(pair,[[seen([40,50,60],200),hidden]]).left.source,'photo')
})

test('9번 제외 시 8번을 윗면으로 보정하거나 9번 색을 쓰지 않는다',()=>{
  const images=photos(specimens(false)[1],1).map((image,i)=>{
    const width=160,height=160,mask=new Uint8Array(width*height)
    const rgba=new Uint8ClampedArray(width*height*4)
    for(let k=0;k<mask.length;k++){
      const x=Math.floor((k%width+.5)*image.width/width)
      const y=Math.floor((Math.floor(k/width)+.5)*image.height/height)
      mask[k]=image.mask[x+y*image.width]
      rgba.set(i===8?[240,0,0,255]:[0,40,180,255],4*k)
    }
    return {...image,mask,rgba,width,height}
  })
  const original=images[8].matrix.slice()
  images[8].matrix[12]+=.02
  const input=images[8].matrix.slice()
  const estimate=estimateRatios(images)
  const base=estimate.projection(defaults)
  assert.notDeepEqual(base.images[8].matrix,input)
  assert.deepEqual(images[8].matrix,input)
  assert.equal(base.images[8].rgba,images[8].rgba)
  const changed=estimate.projection({...defaults,head:1.1})
  assert.ok(Math.abs(changed.matrices.head.elements[0]/base.matrices.head.elements[0]-1.1)<1e-7)
  images[8].matrix=original
  const eight=images.slice(0,8)
  const projection=estimateRatios(eight).projection(defaults)
  assert.equal(projection.images.length,8)
  assert.deepEqual(projection.images[7].matrix,eight[7].matrix)
  images[8].audit={unresolved:true}
  const result=fitViews(images)
  assert.match(result.cause,/9번 사진을 제외/)
  assert.ok(Object.keys(result.colors).length>10)
  for(const sample of Object.values(result.colors))assert.equal(sample.hex>>16,0)
  images[0].audit={unresolved:true}
  const failed=fitViews(images)
  assert.deepEqual(failed.values,defaults)
  assert.equal(failed.colors,undefined)
})

test('공통 판의 상대 노출을 보정하고 튀는 색은 배제한다',()=>{
  const list=Array.from({length:6},(_,i)=>({key:'p'+i}))
  const photo=value=>list.map(()=>seen([value,value,0]))
  const colors=combine(list,[photo(158),photo(193),photo(228)])
  const sample=colors.p0.hex
  assert.ok((sample>>16)>190&&(sample>>16)<215)
  assert.equal(sample&255,0)
  assert.equal(sample>>16,sample>>8&255)
  const stable=combine([{key:'a'}],[[red],[blue],[red]])
  assert.equal(stable.a.hex,combine([{key:'a'}],[[red],[red]]).a.hex)
})

test('색 추출만 실패하면 비율을 보존하고 전체 검사 실패 뒤에는 색을 읽지 않는다',()=>{
  const result={values:{...defaults,head:1.1},reasons:{}}
  let calls=0
  const estimate={projection(values){
    calls++
    assert.equal(values.head,1.1)
    throw Error('사진 색 오류')
  }}
  assert.equal(withColors(result,estimate),result)
  const failed={...result,cause:'정렬 실패'}
  assert.equal(withColors(failed,estimate),failed)
  assert.equal(calls,1)
  assert.equal(result.values.head,1.1)
  assert.equal(fitViews([]).colors,undefined)
})

test('사진 색 확인 개수에 따른 안내 세 가지',()=>{
  assert.equal(colorStatus({count:96,total:96}),'사진의 색을 입혔습니다.')
  assert.equal(colorStatus({count:89,total:96}),'사진의 색을 입혔습니다. 확인하지 못한 7곳은 기본 색을 썼습니다.')
  assert.equal(colorStatus({count:0,total:96}),'사진에서 색을 확인하지 못해 기본 색을 썼습니다.')
})

test('CIEDE2000 기준 색상쌍과 대칭성',()=>{
  const a=[50,2.6772,-79.7751],b=[50,0,-82.7485]
  assert.ok(Math.abs(deltaE00(a,b)-2.0425)<.00005)
  assert.equal(deltaE00(a,b),deltaE00(b,a))
  assert.equal(deltaE00(a,a),0)
})
