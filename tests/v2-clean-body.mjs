import test from 'node:test'
import assert from 'node:assert/strict'
import {cleanse} from '../dist/v2/artic/spill.js'
import {slivers} from '../dist/v2/artic/slivers.js'

// 가운데에 세로로 긴 기체가 있는 사진. paint는 윤곽까지의 거리와 위치로 색을 정한다.
const size=160
function shot(wall,paint){
  const mask=new Uint8Array(size*size),room=new Float32Array(size*size),data=new Uint8ClampedArray(4*size*size)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,d=Math.min(x-39,120-x,y-9,150-y)
    if(d>0){mask[i]=1;room[i]=d}
    data.set([...d>0?paint(d,x,y):wall,255],4*i)
  }
  return {view:{width:size,height:size,mask,photo:{data,width:size,height:size,x:0,y:0,scale:1}},room}
}
const green=[140,190,30],blue=[30,70,160],pixel=({data},x,y)=>[...data.subarray(4*(y*size+x),4*(y*size+x)+3)]
const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t)

test('벽 색이 비친 가장자리에서 벽 색만 덜어 내고 안쪽은 그대로 둔다',()=>{
  const {view,room}=shot(green,d=>d<4?mix(blue,green,.5):blue),before=view.photo.data.slice()
  const [out]=cleanse([view],[room])
  const [r,g,b]=pixel(out.photo,41,80)
  assert.ok(g<=b+12&&r<b,[r,g,b].join())
  assert.deepEqual(pixel(out.photo,80,80),blue)
  assert.ok(out.amount[80*size+41]>.12)
  assert.deepEqual(view.photo.data,before)
})

test('윤곽 안으로 들어온 벽은 기체에서 뺀다',()=>{
  const {view,room}=shot(green,(d,x)=>x<43?green:blue)
  const [out]=cleanse([view],[room])
  assert.equal(out.mask[80*size+41],0)
  assert.equal(out.mask[80*size+60],1)
  assert.equal(view.mask[80*size+41],1)
})

test('배경과 같은 색의 부품이 있거나 배경에 색이 없으면 손대지 않는다',()=>{
  const part=shot(green,(d,x)=>x<80?green:blue),dark=shot([40,41,42],d=>d<4?[90,95,92]:blue)
  for(const {view,room} of [part,dark]){
    const [out]=cleanse([view],[room])
    assert.deepEqual(out.photo.data,view.photo.data)
    assert.deepEqual(out.mask,view.mask)
  }
})

// 꼭짓점 번호를 함께 쓰는 상자. 윗면만 뚜껑이다.
let serial=0
const known=new Map()
function at(x,y,z){
  const k=[x,y,z].join()
  if(!known.has(k))known.set(k,{x,y,z,id:++serial})
  return known.get(k)
}
function box([x0,y0,z0],[x1,y1,z1],source){
  const v=(i,j,k)=>at(i?x1:x0,j?y1:y0,k?z1:z0),out={point:[],cap:[],face:[]}
  const quad=(a,b,c,d,lid)=>{for(const p of [a,b,c,a,c,d])lid?out.cap.push({p}):(out.point.push(p),out.face.push(source))}
  quad(v(0,0,0),v(0,0,1),v(0,1,1),v(0,1,0));quad(v(1,0,0),v(1,1,0),v(1,1,1),v(1,0,1))
  quad(v(0,0,0),v(1,0,0),v(1,0,1),v(0,0,1));quad(v(0,0,0),v(0,1,0),v(1,1,0),v(1,0,0))
  quad(v(0,0,1),v(1,0,1),v(1,1,1),v(0,1,1));quad(v(0,1,0),v(0,1,1),v(1,1,1),v(1,1,0),true)
  return out
}
const join=(id,...list)=>({id,point:list.flatMap(b=>b.point),cap:list.flatMap(b=>b.cap),face:list.flatMap(b=>b.face)})

test('등짐 쪽으로 얇게 썰린 팔의 겉면은 맞닿은 팔로 돌아간다',()=>{
  const arm=join('armR',box([0,0,0],[.1,.3,.1],1)),pack=join('wingR',box([.3,0,0],[.5,.4,.2],2),box([0,0,-.003],[.1,.3,0],3))
  const [move,...rest]=slivers([arm,pack],1)
  assert.equal(rest.length,0)
  assert.equal(move.to,arm)
  assert.equal(move.part,pack)
  assert.ok(move.faces.every(i=>pack.face[i]===3))
  assert.equal(move.faces.length+move.caps.length,12)
  // 손으로 등짐에 칠한 조각은 그대로 둔다.
  assert.equal(slivers([arm,pack],1,new Set([3])).length,0)
})

test('두께가 있는 조각과 아무 데도 닿지 않은 조각은 옮기지 않는다',()=>{
  const arm=join('armR',box([0,1,0],[.1,1.3,.1],1)),body=box([.3,1,0],[.5,1.4,.2],2)
  assert.equal(slivers([arm,join('wingR',body,box([0,1,-.05],[.1,1.3,0],3))],1).length,0)
  assert.equal(slivers([arm,join('wingR',body,box([0,1,-.203],[.1,1.3,-.2],3))],1).length,0)
})
