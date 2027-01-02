import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from '../dist/t.js'
import {props,propMask} from './equipment/props.js'
import {shapeMetrics,tracking} from './equipment/weapon-metrics.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {bounds,inward,outline} from '../dist/v2/equipment/outline.js'
import {tilt,turnMask,facing,facingTurn,gunHold,thickness} from '../dist/v2/equipment/align.js'
import {profile,relief} from '../dist/v2/equipment/relief.js'
import {turned} from '../dist/v2/equipment/guide.js'
import {anchor,clearance,mountTransform,raise,settings,slash} from '../dist/v2/equipment/mount.js'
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
  for(const path of ['play/index.html','auto9/worker.js','artic/worker.js','equipment/worker.js','back/worker.js','back/task.js'])assert.ok(match.test('/v2/'+path),path)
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
// 능선이 솟고 안쪽에 무장이 달린 방패를 옆에서 본 모습. 꼭대기는 왼쪽에서 셋째 몫쯤에 있다.
function ridged(reverse=false){
  const w=400,h=200,mask=new Uint8Array(w*h)
  for(let x=50;x<350;x++){
    const t=(x-50)/300,top=t<.35?100-18*t/.35:100-18*(1-t)/.65,put=(a,b)=>{for(let y=Math.round(a);y<b;y++)mask[y*w+(reverse?w-1-x:x)]=1}
    put(top,120)
    if(t>.15&&t<.8)put(120,135)
    if(t>.35&&t<.45)put(135,155)
  }
  return {mask,w,h}
}
test('두께 사진에서 방패가 솟은 높이를 읽고 안쪽 무장은 뺀다',()=>{
  for(const reverse of [false,true]){
    const {mask,w,h}=ridged(reverse),{height,depth}=profile(mask,w,h),top=Math.max(...height),at=height.indexOf(top)/63
    assert.ok(Math.abs(top-(18/300+20/300-.02))<.015,'높이 '+top)
    assert.ok(Math.abs(at-(reverse?.65:.35))<.08,'꼭대기 '+at)
    assert.equal(depth,.02)
  }
  const flat=new Uint8Array(400*200)
  for(let y=90;y<110;y++)for(let x=50;x<350;x++)flat[y*400+x]=1
  const plate=profile(flat,400,200)
  assert.ok(Math.max(...plate.height)<.01&&Math.abs(plate.depth-20/300)<.005,'곧은 판은 납작하게 둔다')
})
test('솟은 방패도 닫힌 모양이고 가운데가 가장자리보다 높다',()=>{
  const mask=propMask(5)
  for(const found of [undefined,profile(...Object.values(ridged())),profile(...Object.values(ridged(true)))]){
    const shape=relief(mask,480,240,found),mesh=outline(mask,480,240,'shield',shape.depth,shape),m=shapeMetrics(mesh,mask,480,240)
    assert.ok(m.closed&&m.iou>=.95&&m.faces<=4000,JSON.stringify(m))
    const rim=shape.sample(-.5*mesh.box.w/mesh.box.h,.1).lift,top=Math.max(...mesh.lift)
    assert.ok(top>.05&&rim<.2*top)
    const plain=raise(mesh,0),round=raise(mesh,1),more=raise(mesh,2)
    assert.deepEqual([...plain],[...mesh.position])
    assert.ok(Math.max(...round)<=Math.max(...more))
    if(found){
      // 사진의 위아래가 어느 쪽이든 넓은 위쪽에서 가장 높다.
      let best=0;mesh.lift.forEach((v,i)=>{if(v>mesh.lift[best])best=i})
      assert.ok(mesh.position[3*best+1]>0)
    }
  }
})
test('둥근 방패, 십자, 갈라진 방패, 구멍 난 방패도 솟은 채로 닫힌다',()=>{
  const w=400,h=400,shapes={
    둥근:(x,y)=>Math.hypot(x,y)<.8,
    십자:(x,y)=>Math.abs(x)<.25&&Math.abs(y)<.85||Math.abs(y)<.25&&Math.abs(x)<.6,
    갈라진:(x,y)=>Math.abs(x)<.5&&Math.abs(y)<.85&&!(y>.1&&Math.abs(x)<(y-.1)*.4),
    구멍:(x,y)=>Math.abs(x)<.55-.3*Math.abs(y)&&Math.abs(y)<.9&&Math.hypot(x,y+.4)>.12,
    한쪽:(x,y)=>x>-.6&&x<.1+.5*Math.sin(3*y)&&Math.abs(y)<.85
  }
  for(const [name,test] of Object.entries(shapes)){
    const mask=Uint8Array.from({length:w*h},(_,i)=>test((i%w+.5)/w*2-1,(Math.floor(i/w)+.5)/h*2-1)?1:0)
    for(const found of [undefined,profile(...Object.values(ridged()))]){
      const shape=relief(mask,w,h,found),mesh=outline(mask,w,h,'shield',shape.depth,shape),m=shapeMetrics(mesh,mask,w,h)
      assert.ok(m.closed&&m.iou>=.95&&m.faces<=4000&&m.holes===(name==='구멍'?1:0),name+JSON.stringify(m))
      assert.ok([...mesh.lift,...mesh.extra].every(v=>v>=0&&v<=.35),name)
    }
  }
})
test('등짐 막대가 방패를 뚫으면 그만큼 밀고 멀리 튀어나온 공은 넘긴다',()=>{
  const {rig}=createBaseRobotRig(),mask=propMask(5),shape=relief(mask,480,240),h=rig.height
  for(const turn of [false,true]){
    const item={type:'shield',mesh:outline(mask,480,240,'shield',shape.depth,shape),adjust:{...settings('shield'),flip:turn,turn}}
    const m=mountTransform(item,rig,'foreL'),at=z=>new Vector3(0,0,z).applyMatrix4(m),unit=at(1).distanceTo(at(0))
    const inner=Math.max(...[...item.mesh.lift])-item.mesh.depth/2
    const rod=at(inner+.03*h/unit),ball=at(inner+.2*h/unit),inside=at(-.3)
    assert.equal(clearance(inside.toArray(),item.mesh,1,m,.07*h),0)
    assert.equal(clearance(ball.toArray(),item.mesh,1,m,.07*h),0)
    const push=clearance([...inside,...rod,...ball],item.mesh,1,m,.07*h)
    assert.ok(push>=.029*h&&push<.07*h,push/h)
    m.elements[12]+=push+1e-6
    assert.equal(clearance(rod.toArray(),item.mesh,1,m,.07*h),0)
  }
})

const mirrored=(mask,w,h,mx,my)=>Uint8Array.from(mask,(_,i)=>mask[(my?h-1-Math.floor(i/w):Math.floor(i/w))*w+(mx?w-1-i%w:i%w)])
// 앞뒤 손잡이가 있고 길쭉한 총. 총구는 오른쪽이다.
function rifle(){
  const w=480,h=240,mask=new Uint8Array(w*h)
  const fill=(x0,x1,y0,y1)=>{for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)mask[y*w+x]=1}
  fill(40,440,80,120);fill(95,120,120,165);fill(200,222,120,160)
  return {mask,width:w,height:h}
}
test('손잡이를 보고 총구 방향과 위아래를 정하고 뒤쪽 손잡이를 잡는다',()=>{
  const {mask,width:w,height:h}=rifle()
  for(const mx of [false,true])for(const my of [false,true]){
    const hold=gunHold(mirrored(mask,w,h,mx,my),w,h)
    assert.equal(hold.flip,mx);assert.equal(hold.turn,my)
    assert.ok(Math.abs((mx?1-hold.u:hold.u)-.17)<.03&&(my?1-hold.v:hold.v)>.6)
  }
  const plain=new Uint8Array(w*h)
  for(let y=100;y<140;y++)plain.fill(1,y*w+40,y*w+440)
  assert.equal(gunHold(plain,w,h),null)
})
test('앞면과 몇 도 어긋나게 찍은 반대쪽 사진을 돌려서 맞춘다',()=>{
  const front=rifle(),{mask,width:w,height:h}=front
  const back=turnMask(mirrored(mask,w,h,true,false),w,h,6*Math.PI/180)
  const lean=facingTurn(front,back),fixed=turnMask(back.mask,back.width,back.height,lean)
  assert.ok(Math.abs(lean*180/Math.PI+6)<=1)
  assert.ok(facing(front,fixed).score>facing(front,back).score+.1)
  assert.equal(facingTurn(front,{...front,mask:mirrored(mask,w,h,true,false)}),0)
})
