import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from '../dist/t.js'
import {props,propMask} from './equipment/props.js'
import {shapeMetrics,tracking} from './equipment/weapon-metrics.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {bounds,inward,outline} from '../dist/v2/equipment/outline.js'
import {tilt,turnMask,facing,thickness} from '../dist/v2/equipment/align.js'
import {turned} from '../dist/v2/equipment/guide.js'
import {anchor,mountTransform,settings,slash} from '../dist/v2/equipment/mount.js'
import {pose} from '../dist/v2/artic/motion.js'
import {loadout} from '../dist/v2/equipment/state.js'

test('여섯 부품의 닫힌 옆면과 손잡이 구멍',()=>{
  props.forEach(({type},i)=>{
    const mask=propMask(i),result=shapeMetrics(outline(mask,480,240,type),mask,480,240)
    assert.ok(result.closed&&result.iou>=.95&&result.faces<=4000)
    assert.equal(result.holes,i===4?1:0)
  })
})
test('손과 아래팔은 다섯 동작 각 64시점에서 잡는 자리를 유지한다',()=>{
  const {rig,parts}=createBaseRobotRig(),chest=new Box3().setFromObject(parts.chest,true)
  for(const i of [0,5]){
    const type=props[i].type,mesh=outline(propMask(i),480,240,type)
    const result=tracking(rig,{mesh,type},chest)
    assert.ok(result.grip<1e-8&&result.floor<.01)
  }
})
test('윤곽에 섞인 배경색 대신 부품 안쪽의 색을 쓴다',()=>{
  const w=40,h=30,mask=new Uint8Array(w*h)
  for(let y=5;y<25;y++)for(let x=5;x<30;x++)mask[y*w+x]=1
  for(let x=30;x<38;x++)mask[15*w+x]=1
  const from=inward(mask,w,h),at=(x,y)=>[from[y*w+x]%w,Math.floor(from[y*w+x]/w)]
  for(const [x,y] of [[5,5],[5,15],[29,24],[4,15],[15,26]]){const [a,b]=at(x,y);assert.ok(a>=8&&a<27&&b>=8&&b<22,a+','+b)}
  assert.deepEqual(at(15,15),[15,15])
  assert.deepEqual(at(37,15),[37,15],'가는 부분은 제 색을 지킨다')
})
test('타격 순간 칼끝은 손보다 앞에 있고 휘두르기 전에는 뒤로 젖힌다',()=>{
  const {rig}=createBaseRobotRig(),item={type:'blade',mesh:outline(propMask(0),480,240,'blade'),adjust:settings('blade')}
  const tip=new Vector3(.5,0,0).applyMatrix4(mountTransform(item,rig,'handR')),grip=new Vector3(...rig.pins.handR)
  const forward=t=>{const m=pose(rig,'punch',t).matrices;slash(rig,t,m);const d=tip.clone().applyMatrix4(m.handR).sub(grip.clone().applyMatrix4(m.handR));return d.z/d.length()}
  assert.ok(forward(.4375)>.7&&forward(.24)<.1,forward(.4375)+' '+forward(.24))
})
test('방패는 아래팔의 바깥면을 보고 팔을 뚫지 않는다',()=>{
  const {rig}=createBaseRobotRig(),item={type:'shield',mesh:outline(propMask(5),480,240,'shield'),adjust:settings('shield')}
  const m=mountTransform(item,rig,'foreL'),face=new Vector3(0,0,1).transformDirection(m)
  assert.ok(face.x>.999)
  const inner=new Vector3(0,0,-item.mesh.depth/2).applyMatrix4(m)
  assert.ok(inner.x>rig.pins.foreL[0]&&anchor(item,rig,'foreL').y<rig.pins.foreL[1])
})
test('베기 동작은 붙인 뒤에도 기체에 전해진다',async()=>{
  const {baseUnit}=await import('../dist/v2/play/unit.js')
  const actor=baseUnit(createBaseRobotRig())
  let called=0
  actor.slash=()=>called++
  actor.apply('punch',.3);actor.apply('kick',.3)
  assert.equal(called,1)
  assert.ok(actor.mounts.has('handR')&&actor.mounts.has('foreL'))
})
test('실패 뒤 기존 장비와 기체를 유지하고 사진을 바꾸면 장비를 비운다',()=>{
  const kit=loadout(),side={type:'blade',adjust:{scale:1}}
  kit.update({slot:'right',item:side})
  assert.throws(()=>outline(new Uint8Array(64),8,8,'gun'))
  assert.deepEqual(kit.snapshot(),{right:side})
  kit.update({slot:'right',adjust:{scale:1.2}})
  assert.equal(kit.snapshot().right.adjust.scale,1.2)
  kit.reset()
  assert.deepEqual(kit.snapshot(),{})
})
test('격리된 전투 화면에서 여는 워커 폴더에는 모두 격리 헤더를 보낸다',async()=>{
  const fs=await import('node:fs')
  const {headers}=JSON.parse(fs.readFileSync(new URL('../vercel.json',import.meta.url),'utf8'))
  const rule=headers.find(h=>h.headers.some(v=>v.key==='Cross-Origin-Embedder-Policy'))
  const match=new RegExp('^'+rule.source+'$')
  for(const path of ['play/index.html','auto9/worker.js','artic/worker.js','equipment/worker.js'])assert.ok(match.test('/v2/'+path),path)
})
test('비스듬하거나 세로로 찍은 칼을 가로로, 눕혀 찍은 방패를 세로로 놓는다',()=>{
  const blade=propMask(0),shield=propMask(5)
  for(const degrees of [0,12,-35,70,90]){
    const t=turnMask(blade,480,240,degrees*Math.PI/180),angle=tilt(t.mask,t.width,t.height,'blade')
    const fixed=turnMask(t.mask,t.width,t.height,angle),box=bounds(fixed.mask,fixed.width,fixed.height),want=bounds(blade,480,240)
    assert.ok(Math.abs(box.w/want.w-1)<.03&&Math.abs(box.h/want.h-1)<.12,degrees+' '+box.w+'x'+box.h)
  }
  const long=new Uint8Array(300*300)
  for(let y=130;y<170;y++)for(let x=40;x<260;x++)long[y*300+x]=1
  assert.ok(Math.abs(Math.abs(tilt(long,300,300,'shield'))-Math.PI/2)<.01)
  assert.equal(tilt(long,300,300,'blade'),0)
  assert.equal(tilt(shield,480,240,'gun')%(Math.PI/2),0)
})
test('반대쪽 사진은 좌우로 뒤집었는지 위아래로 뒤집었는지 알아낸다',()=>{
  const w=480,h=240,mask=propMask(1),front={mask,width:w,height:h}
  const mirror=(mx,my)=>({width:w,height:h,mask:mask.map((_,i)=>{const x=i%w,y=Math.floor(i/w);return mask[(my?h-1-y:y)*w+(mx?w-1-x:x)]})})
  const over=facing(front,mirror(false,true)),across=facing(front,mirror(true,false))
  assert.ok(over.my&&!over.mx&&over.score>.95)
  assert.ok(across.mx&&!across.my&&across.score>.95)
})
test('두께는 손잡이처럼 튀어나온 곳을 빼고 읽는다',()=>{
  const mask=new Uint8Array(400*200)
  for(let y=90;y<110;y++)for(let x=50;x<350;x++)mask[y*400+x]=1
  for(let y=110;y<160;y++)for(let x=120;x<240;x++)mask[y*400+x]=1
  assert.ok(Math.abs(thickness(mask,400,200,'shield')-20/300)<.01)
})
test('끝을 반대로 찍은 무기도 단추 한 번으로 앞을 향하고 손잡이를 잡는다',()=>{
  const {rig}=createBaseRobotRig(),mesh=outline(propMask(0),480,240,'blade')
  const end=(adjust,x)=>new Vector3(x,0,0).applyMatrix4(mountTransform({type:'blade',mesh,adjust},rig,'handR')).z-rig.pins.handR[2]
  const base=settings('blade'),fixed={...base,...turned('blade',base,'tip')}
  // 칼끝이 왼쪽(-.5)인 사진: 고치면 그 끝이 손보다 훨씬 앞에 있고 손잡이 끝은 손 가까이에 있다.
  assert.ok(end(fixed,-.5)>.3*rig.height&&Math.abs(end(fixed,.5))<.1*rig.height)
  assert.equal(turned('blade',{...base,u:.8,held:true},'tip').u,undefined,'직접 고른 자리는 그대로 둔다')
  const shield=settings('shield'),half=turned('shield',shield,'over')
  assert.ok(half.flip&&half.turn,'방패는 거울상이 아니라 반 바퀴 돌린다')
})
