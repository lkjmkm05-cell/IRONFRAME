import test from 'node:test'
import assert from 'node:assert/strict'
import {closeUp,gaps,mend} from '../dist/v2/auto9/holes.js'

// 회색 배경 위의 흰 기체. 상자마다 마스크와 색을 따로 정한다.
const width=120,height=160
function scene(...boxes){
  const mask=new Uint8Array(width*height),rgba=new Uint8ClampedArray(4*width*height)
  for(let i=0;i<mask.length;i++)rgba.set([120,110,100,255],4*i)
  const fill=([x0,y0,x1,y1],on,rgb)=>{
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){mask[y*width+x]=on;rgba.set(rgb,4*(y*width+x))}
  }
  fill([30,10,90,150],1,[230,230,225])
  for(const [box,rgb] of boxes)fill(box,0,rgb)
  return {width,height,mask,rgba}
}
const white=[225,224,220],backdrop=[120,110,100]
const plate=[50,60,65,80],gap=[70,60,80,80]
const at=(m,x,y)=>m[y*width+x]
const answer=(...values)=>{
  const calls=[]
  return {calls,ask:async(area,flip)=>{calls.push([area,flip]);return ()=>values[calls.length-1]}}
}

test('배경이 비치는 틈은 다시 묻지 않고, 색이 다른 큰 구멍만 고른다',()=>{
  const list=gaps(scene([plate,white],[gap,backdrop],[[40,30,43,33],white]))
  assert.equal(list.length,1)
  assert.equal(list[0].pixels.length,300)
  assert.ok(list[0].distance>100)
})

test('화면 바깥과 이어진 배경은 구멍이 아니다',()=>{
  assert.deepEqual(gaps(scene([[80,60,90,80],white])),[])
})

test('두 번 모두 기체라고 할 때만 메우고 입력은 바꾸지 않는다',async()=>{
  const view=scene([plate,white],[gap,backdrop]),before=view.mask.slice()
  const yes=answer(.9,.8),filled=await mend(view,yes.ask)
  assert.equal(at(filled,55,70),1)
  assert.equal(at(filled,75,70),0)
  assert.deepEqual(yes.calls.map(c=>c[1]),[true,false])
  assert.deepEqual(view.mask,before)
  assert.deepEqual(await mend(view,answer(.9,.2).ask),before)
  const no=answer(.1)
  assert.deepEqual(await mend(view,no.ask),before)
  assert.equal(no.calls.length,1)
})

test('확대 영역은 구멍을 가운데 두고 기체 키에 비례한다',()=>{
  const view=scene([plate,white]),area=closeUp(view,gaps(view)[0])
  assert.ok(Math.abs(area.width-.55*139)<1e-9)
  assert.equal(area.width,area.height)
  assert.ok(Math.abs(area.x+area.width/2-57.5)<1e-9)
  assert.ok(Math.abs(area.y+area.height/2-70)<1e-9)
})
