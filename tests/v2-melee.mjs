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
import {weapons,preview,sheathTime} from '../dist/v2/equipment/melee.js'
import {loadout} from '../dist/v2/equipment/state.js'
import {fit} from '../dist/v2/artic/fit.js'
import {bodyFixture} from './equipment/bodies.js'

const V=(...p)=>new Vector3(...p)
const {rig}=createBaseRobotRig()
const near=(a,b,label)=>assert.ok(a.distanceTo(b)<1e-6,label+' '+a.distanceTo(b))
const katana=weapons.katana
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
    for(const move of ['attack','draw','sheathe'])for(let i=0;i<64;i++){
      const age=(move==='sheathe'?sheathTime:katana.duration)*i/63
      const {matrices:m}=solve(body,'idle',0),feet=[m.footR.clone(),m.footL.clone()]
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
      assert.deepEqual([m.footR,m.footL],feet)
      const point=(gear,x)=>V(x-.5,0,0).applyMatrix4(gear.mesh.matrix).applyMatrix4(m[gear.id])
      near(point(sword,.105),p.grip,'잡는 위치')
      if(p.open>0||move==='attack')near(p.grip,at('handR'),'오른손')
      if(p.open<1)near(point(sword,.232+.768*p.open),point(sheath,.015),'칼집 입구')
    }
  }
})
test('발도 접촉과 납도 해제 전후로 손잡이가 튀지 않는다',async()=>{
  const {actor}=await kit(rig)
  for(const [move,t] of [['draw',.09],['sheathe',.65]]){
    const run=age=>{
      const {matrices:m}=base(rig,'idle',0)
      const p=actor.blade.apply(m,{move,age})
      return {...p,hand:V(...rig.pins.handR).applyMatrix4(m.handR)}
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
test('카타나 · 발도와 일반 베기 모두 0.20초에 한 번만 판정하고 회수 뒤 다시 공격한다',()=>{
  for(const sheath of [true,false]){
    const g=game(sheath)
    for(let i=0;i<2;i++){
      g.request('punch')
      assert.deepEqual(run(g,.199),[])
      assert.equal(g.arms().melee.move,sheath&&!i?'draw':'attack')
      assert.deepEqual(run(g,.002),[{type:'miss',kind:'katana'}])
      assert.deepEqual(run(g,.348),[])
      assert.equal(g.pose().mode,'punch')
      run(g,.002)
      assert.equal(g.pose().mode,'idle')
    }
  }
})
test('칼집이 있을 때만 3초 후 자동 납도하고, 가까운 적과 이동·공격은 납도를 취소한다',()=>{
  for(const action of ['near','walk','punch','kick','none','noSheath']){
    const g=game(action!=='noSheath')
    g.request('punch');run(g,3.53)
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
    const age=(move==='sheathe'?sheathTime:katana.duration)*i/100
    const {matrices:m}=base(rig,'idle',0)
    const {open}=actor.blade.apply(m,{move,age})
    for(const [id,box] of boxes)for(const gear of [sword,sheath]){
      const local=m[id].clone().invert().multiply(m[gear.id]).multiply(gear.mesh.matrix)
      for(let j=0;j<=32;j++){
        const x=gear===sword?-.268+.768*open*j/32:-.5+j/32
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
    const wrist=V(...rig.pins.handR).applyMatrix4(actor.mounts.get('handR').matrixWorld)
    near(V(-.395,0,0).applyMatrix4(sword.mesh.matrixWorld),wrist,mode)
  }
})
