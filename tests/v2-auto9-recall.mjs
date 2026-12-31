import test from 'node:test'
import assert from 'node:assert/strict'
import {camera} from '../dist/v2/auto9/orbit.js'
import {missing,recall,spread} from '../dist/v2/auto9/recall.js'

// 등에 막대가 솟은 상자 기체를 아홉 방향에서 찍는다. 상자의 모서리를 투영한 볼록 껍질로 그린다.
const width=192,height=256,focal=1.2
const body=[-.14,-.3,-.09,.14,.25,.09],rod=[-.03,.25,-.09,.03,.42,-.03]
const armour=[215,214,210],steel=[150,152,158],cloth=[60,62,66]
const solved=Array.from({length:9},(_,i)=>{
  const params=[0,0,Math.log(.62),i===8?0:-i*Math.PI/4,i===8?Math.PI/2:.12,0]
  const {matrix,eye}=camera(params,focal,width,height)
  return {matrix,eye,params,error:.2,confidence:1}
})
function outline([x0,y0,z0,x1,y1,z1],m){
  const p=[]
  for(const x of [x0,x1])for(const y of [y0,y1])for(const z of [z0,z1]){
    const d=m[3]*x+m[7]*y+m[11]*z+m[15]
    p.push([((m[0]*x+m[4]*y+m[8]*z+m[12])/d+1)*width/2,(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)*height/2])
  }
  p.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  const side=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
  const half=list=>{
    const out=[]
    for(const c of list){while(out.length>1&&side(out.at(-2),out.at(-1),c)<=0)out.pop();out.push(c)}
    return out.slice(0,-1)
  }
  const hull=[...half(p),...half(p.reverse())]
  return (x,y)=>hull.every((a,i)=>side(a,hull[(i+1)%hull.length],[x,y])>=0)
}
function shoot(){
  return solved.map(({matrix},i)=>{
    const mask=new Uint8Array(width*height),rgba=new Uint8ClampedArray(4*width*height)
    const inBody=outline(body,matrix),inRod=outline(rod,matrix)
    for(let j=0;j<mask.length;j++){
      const x=j%width+.5,y=(j/width|0)+.5,a=inBody(x,y),b=inRod(x,y)
      mask[j]=a||b?1:0
      rgba.set([...(a?armour:b?steel:cloth),255],4*j)
    }
    return {slot:i+1,width,height,mask,rgba,focal}
  })
}
// 지정한 사진에서 상자 영역을 배경으로 지운다. rgb를 주면 색까지 바꾼다.
function erase(view,[x0,y0,x1,y1],rgb){
  const mask=view.mask.slice(),rgba=view.rgba.slice(),gone=[]
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const j=y*width+x
    if(!mask[j])continue
    mask[j]=0;gone.push(j)
    if(rgb)rgba.set(rgb,4*j)
  }
  assert.ok(gone.length>60)
  return {view:{...view,mask,rgba},gone}
}
const replace=(views,i,v)=>views.map((x,k)=>k===i?v:x)
const box=[84,110,108,140]
const sure=()=>()=>1,never=()=>()=>0

test('온전한 사진은 다시 묻지 않고 받은 값을 그대로 돌려준다',async()=>{
  const views=shoot(),result=await recall(views,solved,{ask:()=>assert.fail()})
  assert.equal(result.views,views)
  assert.equal(result.solved,solved)
  assert.deepEqual(result.recovered,[])
})
test('한 장에서만 지워진 장갑을 AI가 기체라고 하면 메운다',async()=>{
  const clean=shoot(),{view,gone}=erase(clean[1],box),views=replace(clean,1,view)
  const result=await recall(views,solved,{ask:sure})
  assert.deepEqual([...new Set(result.recovered.map(r=>r.slot))],[2])
  assert.ok(gone.filter(j=>result.views[1].mask[j]).length>.9*gone.length)
  assert.equal(result.views[0],views[0])
  assert.equal(view.mask[gone[0]],0,'받은 마스크는 바꾸지 않는다')
  const refused=await recall(views,solved,{ask:never})
  assert.equal(refused.views,views)
})
test('배경이나 배경의 그림자가 비치는 틈은 묻지도 메우지도 않는다',()=>{
  const clean=shoot()
  for(const rgb of [cloth,cloth.map(v=>.6*v)])
    assert.equal(missing(replace(clean,1,erase(clean[1],box,rgb).view),solved).length,0)
  // 바닥 그림자가 많은 윗면은 보지 않는다.
  assert.equal(missing(replace(clean,8,erase(clean[8],[80,110,112,146]).view),solved).length,0)
})
test('빠진 사진이 있어도 나머지에서 찾고, 묻는 횟수를 넘기지 않는다',async()=>{
  const clean=shoot(),views=replace(replace(clean,1,erase(clean[1],box).view),4,null)
  const cameras=replace(solved,4,null)
  const result=await recall(views,cameras,{ask:sure,exclude:4})
  assert.deepEqual([...new Set(result.recovered.map(r=>r.slot))],[2])
  assert.equal(result.views[4],null)
  let asked=0
  await recall(views,cameras,{exclude:4,looks:0,ask:()=>{asked++;return sure()}})
  assert.equal(asked,0)
})
test('AI가 못 알아보는 끝부분은 카메라 오차가 뚜렷하게 줄 때만 채운다',async()=>{
  const clean=shoot(),top=clean[0].mask.indexOf(1)/width|0
  const {view,gone}=erase(clean[0],[60,top,132,top+20]),views=replace(clean,0,view)
  const crooked=solved.map((s,i)=>({...s,error:i?1:3}))
  const align=gain=>(list,{exclude})=>{
    assert.equal(exclude,-1)
    const whole=list[0].mask.reduce((a,b)=>a+b,0)/list[0].mask.length>view.mask.reduce((a,b)=>a+b,0)/view.mask.length
    return solved.map((s,i)=>({...s,error:whole?(i?.8:gain):crooked[i].error}))
  }
  const fixed=await recall(views,crooked,{ask:never,align:align(.7)})
  assert.equal(fixed.recovered[0].slot,1)
  assert.ok(gone.filter(j=>fixed.views[0].mask[j]).length>.9*gone.length)
  assert.equal(fixed.solved[0].error,.7)
  const same=await recall(views,crooked,{ask:never,align:align(2.6)})
  assert.equal(same.views,views)
  assert.equal(same.solved,crooked)
})
test('배경의 다른 물건으로 번지면 넓히지 않는다',()=>{
  const view={width:40,height:40,mask:new Uint8Array(1600)},pixels=[820,821,822]
  assert.equal(spread(view,{pixels,strange:()=>true}),pixels)
  assert.equal(spread(view,{pixels,strange:i=>i>=818&&i<826}).length,8)
})
