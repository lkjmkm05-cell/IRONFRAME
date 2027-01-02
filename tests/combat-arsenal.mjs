import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from '../dist/t.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {outline} from '../dist/v2/equipment/outline.js'
import {settings} from '../dist/v2/equipment/mount.js'
import {sample} from '../dist/v2/equipment/models.js'
import {disposeBody} from '../dist/v2/play/view.js'
import {endPoint} from '../dist/v2/equipment/blade.js'
import {arm} from '../dist/v2/duel/arsenal.js'
import {Puppet,baseRobot,botRobot} from '../dist/v2/duel/puppet.js'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'
import {props,propMask} from './equipment/props.js'

// 브라우저 대신 크기만 있는 사진을 돌려준다. 장착 코드는 실제 것을 쓴다.
globalThis.Image=class{width=480;height=240;async decode(){if(globalThis.badPhoto)throw Error('깨진 사진')}}
const V=(...p)=>new T.Vector3(...p)
const photo=(i,kind,adjust)=>({type:props[i].type,kind,side:new Blob(['x']),mesh:outline(propMask(i),480,240,props[i].type),
  adjust:{...settings(props[i].type),...adjust}})
const rights={none:null,blade:photo(0),flipped:photo(1,undefined,{flip:true,angle:20}),spear:photo(2),photoKatana:photo(1,'katana'),photoSaber:photo(0,'saber'),
  saber:sample('blade','saber'),katana:sample('blade','katana'),gun:photo(3)}
const blades=Object.keys(rights).filter(k=>rights[k]?.type==='blade')
const kit=(name,shield)=>({...rights[name]&&{right:rights[name]},...shield&&{left:photo(5)},...name==='katana'&&{sheath:sample('sheath')}})
const read=name=>fs.readFileSync(new URL('../data/'+name,import.meta.url),'utf8')
const config=createConfig(read('ironframe_combat_balance.json'),read('ironframe_runtime_ext.json'))

const still={hp:1,x:0,y:0,z:0,yaw:0,warp:0,stun:0,state:'WalkIdle',attack:null,melee:false}
const first=age=>({melee:true,attack:{melee:true,stage:1,age,travel:21,windup:6,recovery:18}})
const follow=(stage,age)=>({melee:true,attack:{melee:true,stage,age,travel:7,windup:6,recovery:18}})
const fire={attack:{melee:false,age:4,travel:6,windup:3}}
const joints=['R','L'].flatMap(s=>[['root','thigh'+s,'thigh'+s],['thigh'+s,'shin'+s,'shin'+s],['shin'+s,'foot'+s,'foot'+s],
  ['chest','arm'+s,'arm'+s],['arm'+s,'fore'+s,'fore'+s],['fore'+s,'hand'+s,'hand'+s]]).concat([['root','chest','chest'],['chest','head','head']])

async function ready(name,shield){
  const actor=baseRobot(),missing=await arm(actor,kit(name,shield))
  assert.deepEqual(missing,[])
  const puppet=new Puppet(new T.Scene(),actor,false),{brace}=actor
  actor.brace=(a,m)=>{brace(a,m);puppet.m=m}
  puppet.step=(extra,range=2)=>puppet.update({...still,...extra},0,range,1/60)
  return puppet
}
const at=(p,id)=>V(...p.actor.rig.pins[id]).applyMatrix4(p.m[id])
const tip=p=>p.actor.arms.blade.tip.clone().applyMatrix4(p.m.handR)
// 1타부터 3타까지 이어 친다. 판정 틱은 21, 7, 7이다.
function combo(p,each){
  for(let i=0;i<30;i++)p.step({})
  for(const stage of [1,2,3])for(let age=0;age<=(stage===1?21:7)+(stage===3?18:12);age++){
    p.step(stage===1?first(age):follow(stage,age))
    each(stage,age-(stage===1?21:7))
  }
}

test('every weapon set keeps joints attached and stays in its hand',async()=>{
  const states=[{},{state:'BoostDash',vz:28},{state:'AerialAscent',y:4},{state:'ShieldGuard',guarding:true},fire,{state:'LandingVent'},
    {state:'OverheatShutdown',vz:7},{stun:30},{down:30},{rise:20},first(4),first(21),first(30),follow(2,3),follow(2,9),follow(3,5),follow(3,20),fire,{}]
  for(const name of Object.keys(rights))for(const shield of [false,true]){
    const p=await ready(name,shield),{rig,arms,mounts}=p.actor,label=name+(shield?'+shield':'')
    const limit=rig.height*.002
    let held
    if(arms.blade){
      // 사진에서 고른 손잡이의 자리가 손에서 미끄러지지 않아야 한다.
      const mesh=[...mounts.get('handR').children].find(c=>c.userData.gear)
      held=()=>mesh.matrix.elements.slice()
      const shown=endPoint(rights[name]).applyMatrix4(mesh.matrix)
      assert.ok(shown.distanceTo(arms.blade.tip)<limit,label+' draws its tip where the strike expects it')
    }
    const grip=held?.()
    const check=()=>{
      for(const [a,b,pin] of joints){
        const q=V(...rig.pins[pin]),gap=q.clone().applyMatrix4(p.m[a]).distanceTo(q.applyMatrix4(p.m[b]))
        assert.ok(gap<limit,label+' '+b+' '+gap)
      }
      for(const [k,m] of Object.entries(p.m))assert.ok(Math.abs(m.determinant()-1)<1e-6,label+' '+k)
      if(held)assert.deepEqual(held(),grip,label+' must not slip')
      if(arms.gun){
        const {u,v}=arms.gun.item.adjust,b=arms.gun.item.mesh.box,l=Math.max(b.w,b.h)
        const hold=V((u-.5)*b.w/l,(.5-v)*b.h/l,0).applyMatrix4(arms.gun.mesh.matrix)
        assert.ok(hold.distanceTo(V(...rig.pins.handR))<limit,label+' grip')
      }
    }
    for(const state of states)for(let i=0;i<14;i++){
      p.step({...state,z:(state.vz||0)*i/60});check()
    }
    combo(p,check)
    disposeBody(p.actor.body)
  }
})
test('a blade cuts across, back across, then down, and points ahead on each hit',async()=>{
  for(const name of blades){
    const p=await ready(name),H=p.actor.rig.height,log={1:[],2:[],3:[]}
    combo(p,(stage,t)=>{
      const q=tip(p),hand=at(p,'handR')
      log[stage].push({t,q,ahead:q.clone().sub(hand).normalize().z,cutting:p.stance.cutting!==null})
    })
    const move=(stage,axis)=>{const pick=t=>log[stage].find(s=>s.t===t).q[axis];return pick(3)-pick(-2)}
    assert.ok(move(1,'x')>.15*H,name+' 1 '+move(1,'x')/H)
    assert.ok(move(2,'x')<-.15*H,name+' 2 '+move(2,'x')/H)
    assert.ok(move(3,'y')<-.15*H,name+' 3 '+move(3,'y')/H)
    for(const stage of [1,2,3]){
      const hit=log[stage].find(s=>s.t===0)
      assert.ok(hit.cutting,name+' trail '+stage)
      assert.ok(hit.ahead>.6,name+' '+stage+' points ahead '+hit.ahead)
      const far=Math.max(...log[stage].map(s=>s.q.z))
      assert.ok(hit.q.z>far-.16*H,name+' '+stage+' reaches '+(far-hit.q.z)/H)
      assert.ok(Math.min(...log[stage].map(s=>s.q.y))>p.actor.rig.ground-.1*H,name+' '+stage+' stays above the floor')
    }
    assert.equal(log[3].at(-1).cutting,false)
  }
})
test('a gun leaves both punches to the left fist and the kick to the foot',async()=>{
  const p=await ready('gun'),best={},hit={},ids={1:'handL',2:'handL',3:'footR'}
  combo(p,(stage,t)=>{
    const z=at(p,ids[stage]).z
    best[stage]=Math.max(best[stage]??-9,z)
    if(!t)hit[stage]=z
  })
  for(const stage of [1,2,3])assert.ok(best[stage]-hit[stage]<.02*p.actor.rig.height,stage+' '+(best[stage]-hit[stage]))
})
test('bullets leave the muzzle of a photo gun and the empty left arm of a swordsman',async()=>{
  const aim=async(name,shield)=>{const p=await ready(name,shield);for(let i=0;i<30;i++)p.step(fire,40);return p}
  const gun=await aim('gun'),m=gun.muzzle()
  assert.ok(m.z>1.5&&m.length()<6,'muzzle '+m.toArray())
  const grip=at(gun,'handR'),scale=gun.actor.body.scale.x
  assert.ok(m.z>grip.z*scale+.3,'in front of the hand')
  for(const [name,sign] of [['saber',1],['none',-1],['blade',1]]){
    const q=(await aim(name)).muzzle()
    assert.ok(q.z>1&&Math.sign(q.x)===sign,name+' '+q.toArray())
  }
})
test('a photo shield faces the enemy when guarding',async()=>{
  for(const name of ['none','saber','gun']){
    const p=await ready(name,true)
    for(let i=0;i<40;i++)p.step({state:'ShieldGuard',guarding:true})
    const mesh=p.actor.arms.shield.mesh,body=p.actor.body
    body.updateWorldMatrix(true,true)
    const face=V(0,0,1).transformDirection(mesh.matrixWorld)
    assert.ok(face.z>.9,name+' '+face.toArray())
  }
})
test('a weapon that fails to load is named and left behind',async()=>{
  globalThis.badPhoto=true
  const actor=baseRobot(),{warn}=console
  console.warn=()=>{}
  const missing=await arm(actor,{right:photo(3),left:photo(5)}).finally(()=>{globalThis.badPhoto=false})
  assert.deepEqual(missing,['총','방패'])
  const mixed=baseRobot()
  assert.deepEqual(await arm(mixed,{right:photo(5),left:photo(5)}),['방패'])
  const broken=baseRobot()
  assert.deepEqual(await arm(broken,{right:{type:'blade'},left:photo(5)}),['칼'])
  console.warn=warn
  assert.ok(mixed.arms.shield&&broken.arms.shield&&!broken.blade)
  const p=new Puppet(new T.Scene(),actor,false)
  for(const state of [{},first(21),follow(3,7),fire,{state:'ShieldGuard'}])p.update({...still,...state},0,2,1/60)
})
test('only a katana shows its scabbard',async()=>{
  for(const [kind,n] of [['katana',2],['saber',1]]){
    const actor=baseRobot()
    await arm(actor,{right:sample('blade',kind),sheath:sample('sheath')})
    let gear=0
    actor.body.traverse(o=>{if(o.userData.gear&&!o.isMesh)gear++})
    assert.equal(gear,n,kind)
  }
})
test('changing robots frees every weapon part',async()=>{
  const actor=baseRobot()
  await arm(actor,kit('blade',true))
  const puppet=new Puppet(new T.Scene(),actor,false),left=new Set()
  actor.body.traverse(o=>{if(o.isMesh)for(const x of [o.geometry,...[].concat(o.material),...[].concat(o.material).map(m=>m.map)])if(x){left.add(x);x.addEventListener('dispose',()=>left.delete(x))}})
  assert.ok([...left].filter(x=>x.isTexture).length>=2)
  disposeBody(puppet.use(baseRobot()).body)
  assert.equal(left.size,0)
})
test('the fight is the same whatever the robots hold',async()=>{
  const play=puppets=>{
    const core=new CombatCore(config,{distance:30}),out=[]
    for(let i=0;i<900;i++){
      core.tick({pressed:i%50===0?['melee']:i%50===25?['fire']:[],y:i%200<60?1:0})
      const s=core.snapshot()
      if(puppets){puppets[0].update(s.unit,0,10,1/60);puppets[1].update(s.enemy,0,10,1/60);for(const p of puppets)p.muzzle()}
      out.push(JSON.stringify(core.snapshot()))
    }
    return out
  }
  const plain=play()
  for(const name of ['none','spear','gun'])assert.deepEqual(play([await ready(name,true),new Puppet(new T.Scene(),botRobot(),true)]),plain,name)
})
