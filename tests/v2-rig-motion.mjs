import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V,Matrix4 as M} from '../dist/t.js'
import {modes,solveLeg,pose,sides} from '../dist/v2/rig-trial/motion.js'
import {partition,boundaries} from '../dist/v2/rig-trial/partition.js'
import {stretch,gap} from '../dist/v2/rig-trial/analyze.js'

function sample() {
  const pins={root:[0,0,0],head:[0,.23,0],chest:[0,.1,0],pack:[0,.17,-.1]}
  for(const s of sides) {
    const d=s==='R'?-1:1
    for(const [id,p] of Object.entries({
      thigh:[.055,.02,0],shin:[.1,-.15,.04],foot:[.145,-.4,0],
      arm:[.14,.21,0],fore:[.16,.11,0],hand:[.2,-.02,0],
      skirt:[.06,.08,.08],wing:[.04,.19,-.1]
    }))pins[id+s]=[d*p[0],p[1],p[2]]
  }
  return {pins,height:1,ground:-.5,soles:{R:-.5,L:-.5},stride:.29}
}

test('two-link leg solver handles different lengths and unreachable targets',()=>{
  const a=new V(0,2,0), b=new V(0,1,0),c=new V(0,-1,0),start=new V(1,4,-1)
  for(const goal of [new V(1,3.7,-1),new V(1,2,-1),new V(1,-1,-1)]){
    const r=solveLeg(a,b,c,start,goal,new V(0,0,1))
    assert.ok(Math.abs(r.knee.distanceTo(start)-1)<1e-10)
    assert.ok(Math.abs(r.knee.distanceTo(r.end)-2)<1e-10)
    assert.ok(r.knee.distanceTo(b.clone().applyMatrix4(r.upper))<1e-10)
    assert.ok(r.end.distanceTo(c.clone().applyMatrix4(r.lower))<1e-10)
  }
})
test('only four motions and rigid matrices with matching pivots',()=>{
  const rig=sample()
  assert.deepEqual(Object.keys(modes),['idle','walk','punch','kick'])
  for(const mode in modes)for(let i=0;i<64;i++){
    const {matrices:m}=pose(rig,mode,i/64)
    for(const matrix of Object.values(m)){
      assert.ok(Math.abs(matrix.determinant()-1)<1e-10)
      const e=matrix.elements
      for(let j=0;j<12;j+=4)assert.ok(Math.abs(Math.hypot(e[j],e[j+1],e[j+2])-1)<1e-10)
    }
    for(const s of sides){
      for(const [parent,child] of [['root','thigh'+s],['thigh'+s,'shin'+s],['shin'+s,'foot'+s],['chest','arm'+s],['arm'+s,'fore'+s],['fore'+s,'hand'+s]]){
        const p=new V(...rig.pins[child])
        assert.ok(p.clone().applyMatrix4(m[parent]).distanceTo(p.applyMatrix4(m[child]))<1e-9)
      }
    }
  }
})
test('walking stance stays locked in world space across the loop boundary',()=>{
  const rig=sample()
  for(const s of sides){
    let prev
    for(let n=0;n<256;n++){
      const {feet,advance,matrices}=pose(rig,'walk',n/128)
      if(!feet[s].planted){prev=null;continue}
      const v=new V(...rig.pins['foot'+s]).applyMatrix4(matrices['foot'+s])
      v.z+=advance+Math.floor(n/128)*rig.stride*rig.height
      if(prev)assert.ok(v.distanceTo(prev)<1e-9)
      prev=v
    }
  }
})
test('region map preserves positions and atlas coordinates, separates gap from strain',()=>{
  const packed=new Float32Array(48)
  packed.set([0,0,0,1,0,0,0,1,0, 0,0,0,0,1,0,0,0,1])
  packed.set([.25,.75],42)
  const parts=partition(packed,new Uint8Array([1,0]),['a','b'])
  assert.deepEqual(Array.from(parts[0].uv.slice(0,2)),[.25,.75])
  const seams=boundaries(parts)
  assert.equal(seams[0].points.length,2)
  const matrices={a:new M(),b:new M().makeTranslation(0,0,3)}
  assert.equal(gap(seams,matrices).length,3)
  assert.equal(stretch(parts,matrices),0)
  matrices.a.makeScale(2,2,2)
  assert.equal(stretch(parts,matrices),1)
  assert.throws(()=>partition(packed,[0,2],['a','b']))
})
