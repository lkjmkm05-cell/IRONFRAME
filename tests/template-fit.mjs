import {test} from 'node:test'
import assert from 'node:assert/strict'
import {frame,slots} from '../dist/v2/template/frame.js'
import {loft,panel} from '../dist/v2/template/shells.js'
import {fitSlots,measure} from '../dist/v2/template/fit.js'
import {templateBody} from '../dist/v2/template/render.js'
import {Group,Vector3} from '../dist/t.js'

function specimen(){
  const pins={head:[0,.29,0],chest:[0,.16,0],root:[0,0,0],pack:[0,.18,-.1]}
  for(const [s,k] of [['L',1],['R',-1]]){
    const row={arm:[.13,.24,0],fore:[.17,.12,0],hand:[.25,.01,.03],
      thigh:[.06,.01,0],shin:[.09,-.19,.04],foot:[.13,-.4,0],skirt:[.045,.05,.06],wing:[.17,.36,-.06]}
    for(const [id,[x,y,z]] of Object.entries(row))pins[id+s]=[k*x,y,z]
  }
  return {height:1,ground:-.5,stride:.27,soles:{R:-.5,L:-.5},pins}
}
function watertight(piece){
  const edges=new Map(),p=piece.position
  assert.equal(p.length%9,0)
  assert.equal(p.length,piece.flag.length*3)
  for(let i=0;i<p.length;i+=9){
    const tri=[i,i+3,i+6].map(k=>p.slice(k,k+3).join(','))
    assert.equal(new Set(tri).size,3)
    for(let j=0;j<3;j++){
      const e=[tri[j],tri[(j+1)%3]].sort().join('/')
      edges.set(e,(edges.get(e)||0)+1)
    }
  }
  assert.ok(edges.size>0)
  for(const n of edges.values())assert.equal(n,2)
}

test('pin guides exclude previous labels, cuts and any per-face corrections',()=>{
  const input=specimen()
  const expected=frame(input)
  const actual=frame({...input,keys:[],cuts:{},dividers:[2],labels:new Uint8Array([11]),paint:[[4,3]]})
  assert.deepEqual(actual,expected)
  assert.equal(new Set(slots(actual).map(s=>s.id)).size,22)
  input.pins.armL[0]=4
  assert.notEqual(actual.pins.armL[0],4)
  input.pins.foreR[1]=input.pins.handR[1]
  assert.throws(()=>frame(input),/관절/)
  assert.throws(()=>measure([],actual),/8방향/)
})

test('a measured fork produces a closed panel and preserves its gap',()=>{
  const step=.005
  const rows=Array.from({length:16},(_,i)=>{
    const points=[]
    for(let x=0;x<20;x++)if(i>=12||x<5||x>14)points.push([x*step,-step],[x*step,step])
    return {y:.49-step*i,points}
  })
  const piece=panel({id:'wingR'},rows,step)
  watertight(piece)
  assert.ok(piece.flag.includes(1))
  const p=piece.position
  for(let j=0;j<p.length;j+=3)if(p[j+1]>.449)assert.ok(p[j]<.03||p[j]>.064)
  const shin=loft({id:'shinL'},rows,step)
  watertight(shin)
})

test('no mirrored replacement on an unsupported side, detached noise does not remove a supported panel',()=>{
  const rig=frame(specimen()),step=.005
  const grid=Array.from({length:40},(_,i)=>{
    const points=[]
    if(i<19)for(let j=0;j<25;j++)points.push([.19+j*step,-.022],[.19+j*step,-.018])
    if(i===25)points.push([.22,-.015])
    return {y:.47-i*step,points}
  })
  const {pieces,missing}=fitSlots(rig,{grid,step})
  assert.deepEqual(pieces.map(p=>p.id),['wingL'])
  assert.ok(missing.includes('wingR'))
  assert.ok(missing.includes('head'))
  watertight(pieces[0])
  assert.throws(()=>fitSlots(rig,{grid:[],step}),/사진/)
})

test('wings track the torso with distinct transforms from the head and arms in all three motions',()=>{
  const rig=frame(specimen()),root=new Group()
  const pieces=['head','armL','wingL','wingR'].map(id=>({
    id,position:[0,0,0,.1,0,0,0,.1,0],flag:[0,0,0],uv:[0,0,0,0,0,0]
  }))
  const actor=templateBody(root,{rig,pieces},{})
  for(const m of ['walk','punch','kick'])for(let i=0;i<64;i++){
    const {matrices}=actor.draw(m,i/64)
    for(const id of ['wingL','wingR']){
      const origin=new Vector3(...rig.pins[id])
      const anchor=origin.clone().applyMatrix4(matrices.chest)
      const matrix=root.getObjectByName(id).matrix
      assert.ok(origin.applyMatrix4(matrix).distanceTo(anchor)<1e-10)
      assert.ok(Math.abs(matrix.determinant()-1)<1e-9)
      assert.notEqual(matrix,matrices.armL)
      assert.notEqual(matrix,matrices.head)
    }
  }
  actor.dispose()
  assert.equal(root.children.length,0)
})
