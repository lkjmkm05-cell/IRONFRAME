import assert from 'node:assert/strict'
import test from 'node:test'
import {Quaternion,Vector3} from '../dist/t.js'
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
test('walk is unchanged; attack keeps torso and support foot fixed to original motion',()=>{
  for(const mode of ['walk','punch','kick'])for(let i=0;i<64;i++){
    const state=pose(rig,mode,i/64),base=play(rig,mode,i/64)
    if(mode==='walk')assert.deepEqual(state,base)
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

test('대기 자세는 발을 붙인 채 찍은 다리 모양을 지키고 관절이 이어진다',()=>{
  const turn=(a,b)=>new Quaternion().setFromRotationMatrix(a).angleTo(new Quaternion().setFromRotationMatrix(b))*180/Math.PI
  // 양 밑창의 높이가 달라 한쪽 발이 내려앉는 기체도 확인한다.
  for(const soles of [{R:0,L:0},{R:0,L:.15}]){
    const model={...rig,soles}
    for(let i=0;i<64;i++){
      const {matrices:m,feet}=pose(model,'idle',i/64)
      for(const id of Object.keys(m))assert.ok(Math.abs(m[id].determinant()-1)<1e-9)
      for(const s of ['R','L']){
        assert.ok(feet[s].end.distanceTo(feet[s].target)<1e-8)
        assert.ok(at('foot'+s,m['foot'+s]).distanceTo(feet[s].target)<1e-8)
        assert.ok(at('thigh'+s,m.root).distanceTo(at('thigh'+s,m['thigh'+s]))<1e-8)
        assert.ok(at('shin'+s,m['thigh'+s]).distanceTo(at('shin'+s,m['shin'+s]))<1e-8)
        assert.ok(at('foot'+s,m['shin'+s]).distanceTo(at('foot'+s,m['foot'+s]))<1e-8)
        assert.ok(turn(m['thigh'+s],m['shin'+s])<3)
      }
    }
  }
})
