// 하체(두 다리·스커트)와 몸통(보통·공 모양)을 서로 상관없이 알아보고, 다리 없는 기체가 떠서 움직이는지 본다.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from '../dist/t.js'
import {fit,classify} from '../dist/v2/artic/fit.js'
import {doubts} from '../dist/v2/artic/doubt.js'
import {walkable} from '../dist/v2/artic/stride.js'
import {cutParts} from '../dist/v2/artic/cut.js'
import {corrections} from '../dist/v2/artic/correct.js'
import {pose} from '../dist/v2/artic/motion.js'
import {Stance,decorate} from '../dist/v2/duel/stance.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {baseUnit} from '../dist/v2/play/unit.js'
import {equipment} from '../dist/v2/equipment/mount.js'
import {equipBlade} from '../dist/v2/equipment/blade.js'
import {sample} from '../dist/v2/equipment/models.js'
import {preview,weapons} from '../dist/v2/equipment/melee.js'
import {blockers,bodyNote,compact} from '../dist/v2/auto/session.js'

// 타원 단면을 쌓는다. 줄마다 [높이, 가운데 x, 가운데 z, 반폭, 반깊이]다.
function loft(out,rows,n=20){
  const ring=([y,x,z,w,d])=>Array.from({length:n},(_,i)=>{const a=2*Math.PI*i/n;return [x+w*Math.cos(a),y,z+d*Math.sin(a)]})
  const fine=rows.slice(1).flatMap((b,k)=>{const a=rows[k],m=Math.max(1,Math.round((b[0]-a[0])/2.5));return Array.from({length:m},(_,i)=>a.map((v,j)=>v+(b[j]-v)*i/m))}).concat([rows.at(-1)]),all=fine.map(ring)
  const face=(a,b,c)=>out.push(...a,...b,...c)
  for(let k=1;k<all.length;k++)for(let i=0;i<n;i++){
    const j=(i+1)%n,[a,b]=[all[k-1],all[k]]
    face(a[i],b[i],b[j]);face(a[i],b[j],a[j])
  }
  for(let i=1;i<n-1;i++){face(all[0][0],all[0][i],all[0][i+1]);face(all.at(-1)[0],all.at(-1)[i+1],all.at(-1)[i])}
}
function robot({lower,trunk='standard'},scale=.01){
  const xyz=[]
  if(lower==='skirt')loft(xyz,[[4,0,-6,34,40],[30,0,-5,38,40],[55,0,0,26,26],[66,0,0,14,14]])
  else for(const s of [-1,1])loft(xyz,[[4,12*s,4,8,15],[14,12*s,3,8,14],[18,12*s,0,5,6],[36,12*s,0,8,8],[64,11*s,0,8,8]])
  if(lower==='cape')loft(xyz,[[20,0,-22,36,2],[66,0,-22,30,2]])
  if(trunk==='round')loft(xyz,[[60,0,0,22,24],[90,0,0,34,34],[140,0,0,33,33],[154,0,0,30,30],[162,0,0,12,12]])
  else{
    loft(xyz,[[62,0,0,18,12],[74,0,0,13,10],[90,0,0,21,13],[122,0,0,21,13]])
    loft(xyz,[[120,0,0,7,7],[134,0,0,7,7],[136,0,0,10,10],[152,0,0,10,10],[158,0,0,6,6]])
    for(const s of [-1,1])loft(xyz,[[121,19*s,0,7,9],[139,37*s,0,4,6]])
    // 어깨보다 높이 벌어진 뿔
    for(const s of [-1,1])loft(xyz,[[143,8*s,3,3,3],[149,18*s,3,4,2],[160,34*s,3,4,1.5]],8)
  }
  const wide=trunk==='round'?42:32,far=lower==='skirt'?50:wide+3
  for(const s of [-1,1])loft(xyz,[[trunk==='round'?50:40,far*s,8,5,7],[78,(wide+2)*s,2,6,7],[116,wide*s,0,6,7]])
  const packed=new Float32Array(xyz.length/9*24)
  packed.set(xyz.map(v=>v*scale))
  return packed
}
const made=options=>{const packed=robot(options),out=fit(packed);Object.assign(out.rig,walkable(out.rig));return {packed,...out}}
const skirt=made({lower:'skirt'})
const partAt=({packed,rig,labels},ok)=>new Set([...labels].filter((_,f)=>ok(...[0,1,2].map(k=>(packed[9*f+k]+packed[9*f+3+k]+packed[9*f+6+k])/3))).map(l=>rig.keys[l]))

test('하체와 몸통을 따로 알아본다',()=>{
  const seen=o=>{const a=made(o).rig.anatomy;return [!!a?.skirt,!!a?.round]}
  assert.deepEqual(seen({lower:'skirt'}),[true,false])
  assert.deepEqual(seen({lower:'legs'}),[false,false])
  assert.deepEqual(seen({lower:'cape'}),[false,false],'다리 뒤의 망토는 스커트가 아니다')
  assert.deepEqual(seen({lower:'legs',trunk:'round'}),[false,true])
  assert.deepEqual(seen({lower:'skirt',trunk:'round'}),[true,true])
})
test('스커트는 한 덩어리로 골반에 붙고 팔과 뿔은 따로 나뉜다',()=>{
  const {rig,labels,packed}=skirt
  assert.deepEqual([...partAt(skirt,(x,y)=>y<.6&&Math.abs(x)<.35)],['root'])
  assert.deepEqual([...partAt(skirt,(x,y)=>y>1.45)],['head'],'뿔이 어깨나 가슴을 따라 움직이지 않는다')
  for(const s of ['R','L'])for(const k of ['arm','fore','hand'])assert.ok(labels.includes(rig.keys.indexOf(k+s)),k+s)
  assert.ok(Math.abs(Math.abs(rig.pins.handL[0])-.404)<.02,'손목은 벌어진 팔을 끝까지 따라간다')
  assert.deepEqual(classify(packed,rig),labels)
  assert.deepEqual(blockers(rig,labels),{missing:[],stride:false})
  assert.ok(doubts(packed,rig).every(d=>!/thigh|shin|foot/.test(d.key)))
  const small=compact(rig,labels)
  assert.ok(!cutParts(packed,small.labels,small.rig).some(p=>/^(thigh|shin|foot)/.test(p.id)))
  // 저장한 뒤 관절을 고쳐도 다리가 생기지 않는다.
  const fix=corrections({...small,packed}),pin=fix.pins.handR
  assert.ok(fix.move('handR',[pin[0],pin[1]+.02]))
  assert.ok(!fix.output().rig.keys.some(k=>/^(thigh|shin|foot)/.test(k)))
  assert.match(bodyNote(rig),/다리 없는/)
  assert.equal(bodyNote(made({lower:'legs'}).rig),'')
})
test('다리가 없으면 떠서 나아가고 스커트 밑동으로 들이받는다',()=>{
  const {rig,packed}=skirt,low=[]
  for(let i=0;i<packed.length/24*9;i+=33)if(packed[i+1]<.6&&Math.abs(packed[i])<.35)low.push(new Vector3(packed[i],packed[i+1],packed[i+2]))
  const floor=m=>Math.min(...low.map(p=>p.clone().applyMatrix4(m).y))-rig.ground
  const front=m=>Math.max(...low.filter(p=>p.y<.2).map(p=>p.clone().applyMatrix4(m).z))
  for(const mode of ['idle','walk','punch','kick'])for(let i=0;i<32;i++){
    const {matrices:m}=pose(rig,mode,i/32)
    for(const k in m)assert.ok(Math.abs(m[k].determinant()-1)<1e-6&&m[k].elements.every(Number.isFinite),mode+k)
    if(mode!=='kick')assert.ok(floor(m.root)>-.03*rig.height,mode+' '+i+' '+floor(m.root)/rig.height)
    for(const [a,b] of [['root','chest'],['chest','head'],['chest','armR'],['armR','foreR'],['foreR','handR'],['armL','foreL']]){
      const p=new Vector3(...rig.pins[b]),gap=p.clone().applyMatrix4(m[a]).distanceTo(p.clone().applyMatrix4(m[b]))
      assert.ok(gap<1e-6*rig.height,mode+' '+b+' '+gap)
    }
  }
  const ends=mode=>[0,1-1e-9].map(t=>pose(rig,mode,t).matrices.chest.elements)
  for(const mode of ['idle','walk'])ends(mode)[0].forEach((v,i)=>assert.ok(Math.abs(v-ends(mode)[1][i])<1e-5,mode))
  const reach=t=>front(pose(rig,'kick',t).matrices.root)
  assert.ok(reach(.53125)>reach(0)+.25*rig.height,'타격 시각에 앞으로 나온다')
  assert.ok(reach(.53125)>reach(.2)&&reach(.53125)>reach(.85))
})
test('대전 자세와 근접 무기를 얹어도 스커트 기체가 부서지지 않는다',()=>{
  const {rig}=skirt,stance=new Stance(rig)
  const still={hp:1,x:0,y:0,z:0,yaw:0,warp:0,stun:0,state:'WalkIdle',attack:null,melee:false}
  for(const state of [{vz:12},{state:'BoostDash',vz:28},{state:'AerialAscent',y:4},{state:'LandingVent'},{state:'OverheatShutdown',vz:7},
    {melee:true,attack:{melee:true,stage:3,age:5,travel:7,windup:6,recovery:18}},{down:30},{}])for(let i=0;i<15;i++){
    stance.update({...still,...state,x:0,z:(state.vz||0)*i/60},1,10,1/60)
    const {matrices:m}=pose(rig,stance.mode,stance.t)
    decorate(rig,m,stance)
    for(const k in m)assert.ok(m[k].elements.every(Number.isFinite)&&Math.abs(m[k].determinant()-1)<1e-6,k)
  }
})
test('칼을 베어도 스커트가 바닥 아래로 내려앉지 않는다',async()=>{
  const {rig}=skirt,actor=baseUnit(createBaseRobotRig())
  actor.rig=rig
  const sword=await equipment(actor,sample('blade'))
  sword.attach();equipBlade(actor,sword)
  const hips=new Vector3(...rig.pins.root)
  for(let i=0;i<32;i++){
    const {matrices:m}=pose(rig,'idle',0)
    actor.blade.apply(m,preview(weapons.katana,'punch',i/32*weapons.katana.duration,false),'punch',i/32)
    for(const k in m)assert.ok(m[k].elements.every(Number.isFinite),k)
    const drop=(hips.y-hips.clone().applyMatrix4(m.root).y)/rig.height
    assert.ok(drop<.02,i+' '+drop)
  }
})
