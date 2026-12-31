import test from 'node:test'
import assert from 'node:assert/strict'
import {checkSurface} from '../dist/v2/auto9/components.js'
import {silhouette} from '../dist/v2/auto9/check.js'
import {surfaceNets} from '../dist/v2/reconstruction/surface-nets.js'

const size=48,extent=1,step=2*extent/(size-1),width=320,height=320
// A U-shaped body with a separate cube floating between its two arms.
function mesh(half){
  const field=new Float32Array(size**3).fill(-1)
  for(let i=0;i<field.length;i++){
    const [x,y,z]=[i%size,(i/size|0)%size,i/size**2|0].map(v=>v*step-extent)
    const arm=Math.abs(x)>.5&&Math.abs(x)<.8&&Math.abs(y)<.7
    const base=Math.abs(x)<.8&&y>-.7&&y<-.4
    if((arm||base)&&Math.abs(z)<.4||Math.max(Math.abs(x),Math.abs(y),Math.abs(z))<half)field[i]=1
  }
  return surfaceNets(field,{size,extent})
}
// Orthographic views: the arm hides the cube along x, the base along y.
// Only a view along z, through the gap, can show it.
const side=[0,0,.5,0, 0,1,0,0, 1,0,0,0, 0,0,0,1]
const above=[1,0,0,0, 0,0,.5,0, 0,1,0,0, 0,0,0,1]
const front=[1,0,0,0, 0,1,0,0, 0,0,.5,0, 0,0,0,1]
function photograph({positions:p,indices:t},matrices){
  const geometry={attributes:{position:{count:p.length/3,getX:i=>p[3*i],getY:i=>p[3*i+1],getZ:i=>p[3*i+2]}},
    index:{count:t.length,getX:i=>t[i]}}
  return matrices.map(matrix=>({width,height,matrix,mask:silhouette(geometry,{width,height,matrix})}))
}

test('a detached piece that no photograph needs is a phantom, not a part',()=>{
  const both=mesh(.15),views=photograph(both,[side,above])
  const {mesh:clean,phantoms,removed}=checkSurface(both,step,views)
  assert.deepEqual([phantoms,removed],[1,0])
  assert.ok(clean.indices.length<both.indices.length)
  // Removing it leaves every silhouette exactly as photographed.
  photograph(clean,[side,above]).forEach(({mask},i)=>assert.deepEqual(mask,views[i].mask))
  assert.throws(()=>checkSurface(both,step),/큰 부품/)
})

test('a piece needed by several photographs still stops the restoration',()=>{
  const both=mesh(.15)
  assert.throws(()=>checkSurface(both,step,photograph(both,[side,above,front,front])),/큰 부품/)
})

test('one photograph may disagree only by a small area',()=>{
  const both=mesh(.09),views=photograph(both,[side,above])
  const body=checkSurface(both,step,views).mesh
  const [full]=photograph(both,[front]),[flawed]=photograph(body,[front])
  // Leave a scrap of the cube in one mask, as an imperfect cutout would.
  let scrap=0
  full.mask.forEach((v,i)=>{if(v&&!flawed.mask[i]&&scrap<120){flawed.mask[i]=1;scrap++}})
  assert.equal(scrap,120)
  assert.equal(checkSurface(both,step,[...views,flawed]).phantoms,1)
  assert.throws(()=>checkSurface(both,step,[...views,flawed,flawed]),/큰 부품/)
  assert.throws(()=>checkSurface(both,step,[...views,full]),/큰 부품/)
})

test('a gap in the mask at the same place does not count as evidence for the piece',()=>{
  const both=mesh(.15),views=photograph(both,[side,above])
  const seen=photograph(checkSurface(both,step,views).mesh,[front,front])
  assert.equal(checkSurface(both,step,[...views,...seen]).phantoms,1)
})

test('the photo flow keeps needed pieces but still drops phantoms',()=>{
  const both=mesh(.15)
  const kept=checkSurface(both,step,photograph(both,[side,above,front,front]),true)
  assert.equal(kept.mesh.indices.length,both.indices.length)
  const clean=checkSurface(both,step,photograph(both,[side,above]),true)
  assert.equal(clean.phantoms,1)
  assert.ok(clean.mesh.indices.length<both.indices.length)
})
