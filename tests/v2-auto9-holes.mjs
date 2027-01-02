import test from 'node:test'
import assert from 'node:assert/strict'
import {closeUp,gaps,mend,mistaken} from '../dist/v2/auto9/holes.js'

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

test('작은 구멍은 배경에 없는 색이거나 비친 빛처럼 서서히 밝아질 때만 바로 메운다',async()=>{
  // 흰 배경 앞의 하늘색 장갑
  const w=200,h=300,mask=new Uint8Array(w*h),rgba=new Uint8ClampedArray(4*w*h).fill(250)
  const put=(i,on,rgb)=>{mask[i]=on;rgba.set(rgb,4*i)}
  for(let y=20;y<280;y++)for(let x=30;x<170;x++)put(y*w+x,1,[80,170,210])
  const round=(cx,cy,paint)=>{
    for(let y=cy-20;y<cy+20;y++)for(let x=cx-20;x<cx+20;x++)paint(y*w+x,Math.hypot(x-cx,y-cy))
  }
  const red=70*w+70,shine=140*w+70,real=210*w+70
  round(70,70,(i,r)=>{if(r<3.5)put(i,0,[150,40,40])})
  round(70,140,(i,r)=>{const t=Math.min(1,Math.max(0,(18-r)/15));rgba.set([80+170*t,170+80*t,210+40*t,255],4*i);if(r<3.5)mask[i]=0})
  round(70,210,(i,r)=>{if(r<3.5)put(i,0,[250,250,250])})
  const view={width:w,height:h,mask,rgba}
  assert.deepEqual(mistaken(view).map(g=>g.sure),[true,true,false])
  const calls=[],ask=p=>async()=>{calls.push(p);return ()=>p}
  const kept=await mend(view,ask(.8))
  assert.deepEqual([red,shine,real].map(i=>kept[i]),[1,1,0])
  assert.equal(calls.length,1)
  assert.equal((await mend(view,ask(.95)))[real],1)
})
