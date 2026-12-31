import test from 'node:test'
import assert from 'node:assert/strict'
import {fit,classify} from '../dist/v2/artic/fit.js'

// A model kit with shoulder fins as high as the head, a pack, and wings
// that sit behind the arms and are wider than them.
function kit(scale=1,dx=0,dy=0,dz=0){
  const xyz=[]
  const box=(x,lo,hi,width,depth,z=0)=>{
    // Subdivide in height so the depth histogram sees real surface area.
    const n=Math.max(1,Math.round((hi-lo)/3))
    for(let k=0;k<n;k++){
      const a=lo+(hi-lo)*k/n,b=lo+(hi-lo)*(k+1)/n
      const corner=i=>[(x+(i&1?1:-1)*width/2)*scale+dx,(i&2?b:a)*scale+dy,(z+(i&4?1:-1)*depth/2)*scale+dz]
      for(const [p,q,r,s] of [[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]])
        for(const i of [p,q,r,p,r,s])xyz.push(...corner(i))
    }
  }
  box(0,74,85,40,22);box(0,85,97,24,16);box(0,97,122,44,26);box(0,122,134,84,24)
  box(0,134,160,18,20)
  for(const s of [-1,1]){
    box(12*s,0,8,14,28,4);box(12*s,8,24,16,20);box(12*s,24,28,8,9);box(12*s,28,45,15,16);box(12*s,45,74,14,14)
    box(35*s,74,122,11,14);box(35*s,134,158,10,14)
    box(44*s,60,170,30,5,-26)
  }
  box(0,100,140,30,10,-22)
  const packed=new Float32Array(xyz.length/9*24)
  packed.set(xyz)
  return packed
}
const mesh=kit(),{rig,labels}=fit(mesh)
const names=(x0,x1,y0,y1,z0,z1)=>{
  const out=new Set()
  labels.forEach((l,f)=>{
    const c=k=>(mesh[9*f+k]+mesh[9*f+3+k]+mesh[9*f+6+k])/3
    if(c(0)>x0&&c(0)<x1&&c(1)>y0&&c(1)<y1&&c(2)>z0&&c(2)<z1)out.add(rig.keys[labels[f]])
  })
  return [...out].sort()
}

test('back equipment is separated from arms that it overlaps from the front',()=>{
  assert.deepEqual(names(25,70,60,170,-40,-20),['wingL'])
  assert.deepEqual(names(-70,-25,60,170,-40,-20),['wingR'])
  assert.deepEqual(names(-10,10,100,140,-40,-15),['pack'])
})
test('head, shoulder fins and limbs get their own parts',()=>{
  assert.deepEqual(names(-8,8,145,161,-12,12),['head'])
  assert.ok(!names(29,42,136,160,-10,10).includes('head'))
  for(const [s,x] of [['R',-35],['L',35]]){
    assert.deepEqual(names(x-7,x+7,74,80,-10,10),['hand'+s])
    const p=k=>rig.pins[k+s][1]
    assert.ok(p('arm')>p('fore')&&p('fore')>p('hand')&&p('hand')>74)
    assert.ok(p('thigh')>p('shin')&&p('shin')>p('foot'))
    assert.ok(p('foot')>22&&p('foot')<30,'the cut follows the narrow ankle')
    for(const k of ['arm','fore','hand','thigh','shin','foot'])assert.ok(labels.includes(rig.keys.indexOf(k+s)),k+s)
  }
})
test('the result is deterministic, reclassifiable and independent of size and place',()=>{
  assert.deepEqual(classify(mesh,rig),labels)
  const moved=fit(kit(.006,.2,-.5,.1))
  let differ=0
  moved.labels.forEach((l,i)=>{if(moved.rig.keys[l]!==rig.keys[labels[i]])differ++})
  assert.ok(differ<=.02*labels.length,String(differ))
  assert.ok(Math.abs(moved.rig.stride-rig.stride)<1e-3)
})
