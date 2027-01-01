import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Box3} from '../dist/t.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {pose as photo} from '../dist/v2/artic/motion.js'
import {pose as base} from '../dist/v2/play/pose.js'
import {Match} from '../dist/v2/play/match.js'
import {baseUnit} from '../dist/v2/play/unit.js'
import {equipment} from '../dist/v2/equipment/mount.js'
import {equipBlade} from '../dist/v2/equipment/blade.js'
import {sample} from '../dist/v2/equipment/models.js'
import {weapons,preview,sheathTime,releaseTime,timing} from '../dist/v2/equipment/melee.js'
import {loadout} from '../dist/v2/equipment/state.js'
import {fit} from '../dist/v2/artic/fit.js'
import {bodyFixture} from './equipment/bodies.js'

const V=(...p)=>new Vector3(...p)
const {rig}=createBaseRobotRig()
const near=(a,b,label)=>assert.ok(a.distanceTo(b)<1e-6,label+' '+a.distanceTo(b))
const katana=weapons.katana
function palm(body,m,s){
  const center=V(...body.pins['hand'+s]).addScaledVector(V(s==='R'?-.0055:.0055,-.042,.0165),body.height)
  return center.applyMatrix4(m['hand'+s])
}
const length=move=>move==='sheathe'?sheathTime:timing(katana,move==='draw').duration
const left=.167*.20
async function kit(rig){
  const actor=baseUnit(createBaseRobotRig())
  actor.rig=rig
  const sword=await equipment(actor,sample('blade')),sheath=await equipment(actor,sample('sheath'))
  sword.attach();sheath.attach();equipBlade(actor,sword,sheath)
  return {actor,sword,sheath}
}
test('카타나 · 기본 기체와 사진 관절의 베기, 발도, 납도 각 64시점에서 강체와 지지발, 손잡이 연결',async()=>{
  for(const [solve,body] of [[base,rig],[photo,fit(bodyFixture(3).packed).rig]]){
    const {actor,sword,sheath}=await kit(body)
    const {matrices:ready}=solve(body,'idle',0)
    actor.blade.apply(ready,{move:'ready'})
    for(const move of ['attack','draw','sheathe'])for(let i=0;i<64;i++){
      const age=length(move)*i/63
      const {matrices:m}=solve(body,'idle',0)
      const p=actor.blade.apply(m,{move,age})
      const bind=k=>V(...body.pins[k]),at=(k,id=k)=>bind(k).applyMatrix4(m[id])
      for(const mat of Object.values(m)){
        assert.ok(mat.elements.every(Number.isFinite))
        assert.ok(Math.abs(mat.determinant()-1)<1e-7)
      }
      for(const side of ['R','L']){
        const a='arm'+side,b='fore'+side,c='hand'+side
        near(at(a),at(a,'chest'),'어깨')
        near(at(b),at(b,a),'팔꿈치')
        near(at(c),at(c,b),'손목')
        for(const [x,y] of [[a,b],[b,c]])assert.ok(Math.abs(at(x).distanceTo(at(y))-bind(x).distanceTo(bind(y)))<1e-6)
      }
      for(const s of ['L','R']){
        near(at('thigh'+s),at('thigh'+s,'root'),'골반')
        near(at('shin'+s),at('shin'+s,'thigh'+s),'무릎')
        near(at('foot'+s),at('foot'+s,'shin'+s),'발목')
      }
      if(move==='attack')near(at('footL'),bind('footL').applyMatrix4(ready.footL),'지지발')
      const point=(gear,x)=>V(x-.5,0,0).applyMatrix4(gear.mesh.matrix).applyMatrix4(m[gear.id])
      near(point(sword,.167),p.grip,'잡는 위치')
      if(p.open>0||move==='attack')near(p.grip,palm(body,m,'R'),'오른손')
      if(move==='attack'||move==='draw'&&age>=katana.draw)near(point(sword,left),palm(body,m,'L'),'왼손')
      if(p.open<1)near(point(sword,.26+.74*p.open),point(sheath,.015),'칼집 입구')
    }
  }
})
test('발도 접촉과 납도 해제 전후로 손잡이가 튀지 않는다',async()=>{
  const {actor}=await kit(rig)
  for(const [move,t] of [['draw',katana.draw*(1-releaseTime/sheathTime)],['sheathe',releaseTime]]){
    const run=age=>{
      const {matrices:m}=base(rig,'idle',0)
      const p=actor.blade.apply(m,{move,age})
      return {...p,hand:palm(rig,m,'R')}
    }
    const before=run(t-1e-6),contact=run(t),after=run(t+1e-6)
    near(before.grip,after.grip,'인계')
    near(contact.grip,contact.hand,'손')
    assert.ok(before.blade.angleTo(after.blade)<1e-6)
  }
})
function game(sheath=true){
  const g=new Match(rig,()=>.5,{melee:'katana',sheath})
  g.foes=[]
  return g
}
function run(g,time,input={}){
  const events=[]
  for(let left=time;left>1e-9;left-=.07)events.push(...g.step(Math.min(left,.07),input))
  return events
}
test('카타나 · 사거리와 부채꼴 경계, 여러 기 동시 타격, 밀어내기',()=>{
  const g=game()
  const foe=(angle,d)=>({x:Math.sin(angle)*d,z:-Math.cos(angle)*d,hp:3})
  const a=katana.halfAngle,r=katana.reach
  g.foes=[foe(-a+.001,r-.001),foe(0,r),foe(a+.001,r-.001),foe(0,r+.001),foe(Math.PI,3)]
  g.impact('melee')
  assert.deepEqual(g.foes.map(f=>f.hp),[1,1,3,3,3])
  assert.ok(Math.abs(g.foes[1].z+r+katana.push)<1e-8)
})
test('카타나 · 발도 여부에 맞춰 수직 베기 14프레임에 한 번만 판정한다',()=>{
  for(const sheath of [true,false]){
    const g=game(sheath)
    for(let i=0;i<2;i++){
      g.request('punch')
      assert.deepEqual(run(g,katana.impact-.001+(sheath&&!i?katana.draw:0)),[])
      assert.equal(g.arms().melee.move,sheath&&!i?'draw':'attack')
      assert.deepEqual(run(g,.002),[{type:'miss',kind:'katana'}])
      assert.deepEqual(run(g,katana.duration-katana.impact-.002),[])
      assert.equal(g.pose().mode,'punch')
      run(g,.002)
      assert.equal(g.pose().mode,'idle')
    }
  }
})
test('칼집이 있을 때만 3초 후 자동 납도하고, 가까운 적과 이동·공격은 납도를 취소한다',()=>{
  for(const action of ['near','walk','punch','kick','none','noSheath']){
    const g=game(action!=='noSheath')
    g.request('punch');run(g,3+katana.duration+(g.sheath?katana.draw:0)-.02)
    assert.equal(g.arms().melee.move,'ready')
    run(g,.33)
    if(action==='noSheath'){
      run(g,2);assert.equal(g.arms().melee.move,'ready');continue
    }
    assert.equal(g.arms().melee.move,'sheathe')
    if(action==='none'){
      run(g,.8);assert.equal(g.arms().melee.move,'stowed');continue
    }
    if(action==='near')g.spawn(0,4)
    if(['kick','punch'].includes(action))g.request(action)
    g.step(.04,action==='walk'?{z:-1}:{})
    assert.notEqual(g.arms().melee.move,'sheathe')
    assert.equal(g.pose().mode,action==='near'?'idle':action)
  }
})
test('예전 칼의 저장 칸과 기본 베기는 그대로, 칼집은 독립 칸이다',()=>{
  const kit=loadout(),right={type:'blade',adjust:{scale:1}},left={type:'shield'}
  kit.update({slot:'right',item:right});kit.update({slot:'left',item:left})
  kit.update({slot:'sheath',item:sample('sheath')})
  assert.equal(kit.snapshot().sheath.adjust.u,.015)
  kit.update({slot:'sheath',item:null})
  assert.deepEqual(kit.snapshot(),{right,left})
  const g=new Match(rig,()=>.5,{melee:kit.snapshot().right.kind})
  g.request('punch')
  assert.equal(run(g,.176)[0].kind,'punch')
  assert.equal(preview(katana,'draw',.2,true).age,.2)
  assert.deepEqual(preview(katana,'idle',1,false),{move:'ready'})
})

test('기본 카타나와 칼집 중심선은 몸통, 머리, 허벅지, 왼손과 아래팔의 경계를 피한다',async()=>{
  const robot=createBaseRobotRig(),{actor,sword,sheath}=await kit(robot.rig)
  const boxes=['root','chest','head','thighR','thighL','foreL','handL'].map(id=>[id,new Box3().setFromObject(robot.parts[id])])
  for(const move of ['attack','draw','sheathe'])for(let i=0;i<101;i++){
    const age=length(move)*i/100
    const {matrices:m}=base(rig,'idle',0)
    const {open}=actor.blade.apply(m,{move,age})
    for(const [id,box] of boxes)for(const gear of [sword,sheath]){
      const local=m[id].clone().invert().multiply(m[gear.id]).multiply(gear.mesh.matrix)
      for(let j=0;j<=32;j++){
        const x=gear===sword?-.24+.74*open*j/32:-.5+j/32
        assert.ok(!box.containsPoint(V(x,0,0).applyMatrix4(local)),move+' '+age+' '+id)
      }
    }
  }
})

test('칼집이 없는 기본 기체에서 걷기, 베기, 발차기 전환 중에도 칼은 손에 고정된다',async()=>{
  const actor=baseUnit(createBaseRobotRig()),sword=await equipment(actor,sample('blade'))
  sword.attach()
  equipBlade(actor,sword)
  for(const mode of ['idle','walk','punch','kick','walk'])for(let i=0;i<64;i++){
    const t=i/64
    actor.ready={melee:preview(katana,mode,t*katana.duration,false)}
    actor.apply(mode,t,1/60)
    actor.body.updateMatrixWorld(true)
    const wrist=palm(rig,{handR:actor.mounts.get('handR').matrixWorld},'R')
    near(V(-.333,0,0).applyMatrix4(sword.mesh.matrixWorld),wrist,mode)
  }
})

test('60 Hz · 타격은 14프레임에 한 번, 36프레임에 종료하며 기체 축은 이동하지 않는다',()=>{
  const g=game(false),contacts=[]
  g.request('punch')
  for(let f=1;f<=36;f++){
    const events=g.step(1/60)
    for(const e of events)if(e.kind==='katana')contacts.push(f)
    assert.deepEqual(g.player,{x:0,z:0})
    assert.equal(g.motor.action,f<36?'melee':'')
  }
  assert.deepEqual(contacts,[14])
})

test('수직 일섬 · 7가지 사진 체형에서도 두 손을 붙이고 지면을 지키며 잔심 후 원위치로 복귀한다',async()=>{
  for(let k=-1;k<7;k++){
    const body=k<0?rig:fit(bodyFixture(k).packed).rig
    const {actor,sword}=await kit(body)
    const solve=k<0?base:photo
    let last,first,fast=0,peak,front,hold
    for(let f=0;f<=36;f++){
      const {matrices:m}=solve(body,'idle',0)
      actor.blade.apply(m,{move:'attack',age:f/60},'punch',f/36)
      const at=(u,v=0)=>V(u-.5,v,0).applyMatrix4(sword.mesh.matrix).applyMatrix4(m.handR)
      near(at(.167),palm(body,m,'R'),'코등이')
      near(at(left),palm(body,m,'L'),'자루 끝')
      const tip=at(1,.046),foot=V(...body.pins.footR).applyMatrix4(m.footR)
      assert.ok(tip.y>body.ground,'바닥 '+k+' '+f)
      assert.ok(Math.abs(tip.x-body.pins.root[0])<1e-6,'수직 평면')
      if(f===0){first=m;front=foot}
      if(f===9)assert.ok(tip.z<0&&tip.y>body.ground+body.height,'상단 준비')
      if(f===14)assert.ok(foot.z-front.z>.15&&tip.y<at(.167).y,'하단 정지')
      if(f===19)hold=tip
      if(f===22)near(tip,hold,'잔심')
      if(f===36)for(const key in m)for(let j=0;j<16;j++)assert.ok(Math.abs(m[key].elements[j]-first[key].elements[j])<1e-7,key)
      if(last&&last.distanceTo(tip)>fast){fast=last.distanceTo(tip);peak=f}
      last=tip
    }
    assert.equal(peak,14)
  }
})
