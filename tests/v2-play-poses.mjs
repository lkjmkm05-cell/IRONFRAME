import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from '../dist/t.js'
import {Motion} from '../dist/motion.js'
import {modes,pose as trial} from '../dist/v2/rig-trial/motion.js'
import {attackPhase,pose} from '../dist/v2/play/pose.js'

function fixture() {
  const pins={root:[0,.04,0],chest:[0,.12,0],head:[0,.25,.02],pack:[0,.2,-.08]}
  for(const side of ['L','R']) {
    const sign=side==='R'?-1:1
    for(const [name,[x,y,z]] of Object.entries({
      thigh:[.069,.018,.01],shin:[.098,-.14,.05],foot:[.14,-.39,.01],
      arm:[.122,.216,.025],fore:[.16,.109,.011],hand:[.19,.006,.042],
      skirt:[.06,.07,.1],wing:[.05,.25,-.11]
    })) pins[name+side]=[x*sign,y,z]
  }
  return {pins,height:.98,ground:-.49,soles:{L:-.49,R:-.491},stride:.3}
}
const pin=(rig,key,matrix)=>new Vector3(...rig.pins[key]).applyMatrix4(matrix)

test('punch lifts into guard and extends the knuckles downrange',()=>{
  const rig=fixture(),t=modes.punch.peak
  const wrist=time=>pin(rig,'handR',pose(rig,'punch',time).matrices.handR)
  assert.ok(wrist(.22).y>wrist(0).y+.08)
  assert.ok(wrist(t).z>wrist(.22).z+.15)
  assert.ok(Math.abs(wrist(t).y-wrist(.22).y)<.05)
  const axis=new Vector3(...rig.pins.handR).sub(new Vector3(...rig.pins.foreR))
  axis.transformDirection(pose(rig,'punch',t).matrices.handR)
  assert.ok(axis.z>.99)
})

test('low kick keeps forward reach while lowering toe and locking the supporting foot',()=>{
  const rig=fixture(),toe=new Vector3(-.18,-.48,.14)
  const strike=solver=>toe.clone().applyMatrix4(solver(rig,'kick',modes.kick.peak).matrices.footR)
  const before=strike(trial),after=strike(pose)
  assert.ok(after.y<before.y-.1*rig.height)
  assert.ok(after.z>toe.z+.29*rig.height)
  for(let i=0;i<64;i++){
    const {feet}=pose(rig,'kick',i/64)
    assert.ok(feet.L.planted)
    assert.ok(feet.L.target.distanceTo(feet.L.end)<1e-8)
  }
})

test('strike clocks line up with V64 engine contact, not the end of the action',()=>{
  for(const kind of ['punch','kick']) {
    const motor=new Motion(),position=new Vector3()
    motor.act(kind)
    let hits=0,prev=0
    while(motor.action && motor.age<2){
      const contact=motor.update(position,.005)
      const phase=attackPhase(kind,motor.age)
      assert.ok(phase>=prev && phase<=1)
      if(contact) {
        assert.equal(contact,kind)
        assert.ok(prev<modes[kind].peak && phase>=modes[kind].peak)
        hits++
      }
      prev=phase
    }
    assert.equal(hits,1)
    assert.equal(prev,1)
  }
})

test('combat poses share their joint origins and preserve idle and walk',()=>{
  const rig=fixture()
  for(let i=0;i<64;i++){
    const time=i/64
    for(const kind of ['idle','walk'])assert.deepEqual(pose(rig,kind,time),trial(rig,kind,time))
    for(const kind of ['punch','kick']){
      const {matrices:m}=pose(rig,kind,time)
      for(const [parent,child] of [['chest','armR'],['armR','foreR'],['foreR','handR'],['root','thighR'],['thighR','shinR'],['shinR','footR']]){
        assert.ok(pin(rig,child,m[parent]).distanceTo(pin(rig,child,m[child]))<1e-8)
        assert.ok(Math.abs(m[child].determinant()-1)<1e-8)
      }
    }
  }
})
