import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from '../dist/t.js'
import {pose} from '../dist/v2/artic/motion.js'
import {pose as play} from '../dist/v2/play/pose.js'

const pins={root:[0,5,0],chest:[0,7,0],head:[0,9,0],pack:[0,7,-1]}
for(const [s,x] of [['L',1],['R',-1]]){
  pins['thigh'+s]=[x,5,0]
  pins['shin'+s]=[x,3,.5]
  pins['foot'+s]=[x,1,0]
  pins['skirt'+s]=[x,5,1]
  pins['arm'+s]=[2*x,8,0]
  pins['fore'+s]=[2*x,7,0]
  pins['hand'+s]=[2*x,6,0]
  pins['wing'+s]=[x,8,-1]
}
const rig={pins,stride:.2,height:10,ground:0,soles:{R:0,L:0}}
const at=(key,m)=>new Vector3(...pins[key]).applyMatrix4(m)
test('rest and walk are unchanged; attack keeps torso and support foot fixed to original motion',()=>{
  for(const mode of ['walk','idle','punch','kick'])for(let i=0;i<64;i++){
    const state=pose(rig,mode,i/64),base=play(rig,mode,i/64)
    if(mode==='walk'||mode==='idle')assert.deepEqual(state,base)
    const m=state.matrices
    for(const id of ['root','chest','head','footL'])assert.deepEqual(m[id],base.matrices[id])
    for(const id of Object.keys(m))assert.ok(Math.abs(m[id].determinant()-1)<1e-9)
    for(const side of ['L','R']){
      const a='arm'+side,b='fore'+side,c='hand'+side
      assert.ok(at(a,m['guard'+side]).distanceTo(at(a,m.chest))<1e-8)
      assert.ok(at(b,m[a]).distanceTo(at(b,m[b]))<1e-8)
      assert.ok(at(c,m[b]).distanceTo(at(c,m[c]))<1e-8)
      assert.ok(at('foot'+side,m['foot'+side]).distanceTo(state.feet[side].end)<1e-8)
    }
  }
})
