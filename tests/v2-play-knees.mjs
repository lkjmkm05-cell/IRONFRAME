import test from 'node:test'
import assert from 'node:assert/strict'
import {finishKnees} from '../dist/v2/play/knees.js'

// A small rectangular seam, once for each leg. No personal mesh is needed.
function fixture(scale=1){
  const rig={pins:{}},parts=[]
  for(const [s,x] of [['L',2],['R',-2]]){
    rig.pins['shin'+s]=[x*scale,0,0]
    const patch=[x-1,0,-1,x+1,0,-1,x-1,0,1,x-1,0,1,x+1,0,-1,x+1,0,1]
    for(const id of ['thigh'+s,'shin'+s]){
      parts.push({id,position:Float32Array.from(patch,v=>v*scale)})
    }
  }
  return finishKnees(parts,rig,null)
}
test('each knee is a closed rigid shell fitted to the cut edges',()=>{
  const base=fixture()
  assert.deepEqual(base.map(p=>p.id),['shinR','shinL'])
  const larger=fixture(2)
  let triangles=0
  for(const [index,shell] of base.entries()){
    const p=shell.mesh.geometry.attributes.position.array
    const q=larger[index].mesh.geometry.attributes.position.array
    assert.deepEqual(p.map(v=>v*2),q)
    assert.ok(p.length>0 && p.every(Number.isFinite))
    triangles+=p.length/9
    const edges=new Map()
    for(let i=0;i<p.length;i+=9){
      const points=[0,3,6].map(j=>p.slice(i+j,i+j+3).join(','))
      for(let j=0;j<3;j++){
        const edge=[points[j],points[(j+1)%3]].sort().join('/')
        edges.set(edge,(edges.get(edge)||0)+1)
      }
    }
    assert.ok([...edges.values()].every(count=>count===2))
  }
  assert.ok(49500+12*20+triangles<=50000)
})
test('a missing boundary cannot silently produce a generic knee',()=>{
  assert.deepEqual(finishKnees([],{pins:{}},null),[])
})
