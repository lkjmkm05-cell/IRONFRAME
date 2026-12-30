import test from 'node:test'
import assert from 'node:assert/strict'
import {angles,conflicts,guard} from '../dist/v2/auto9/guard.js'
import {checkSurface} from '../dist/v2/auto9/components.js'
import {carve} from '../dist/v2/reconstruction/visual-hull.js'
import {camera} from '../dist/v2/auto9/orbit.js'

function makeViews(){
  const width=64,height=64,focal=1.1
  const views=[],solved=[]
  for(let i=0;i<9;i++){
    const mask=new Uint8Array(width*height)
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)
      if(Math.hypot(x-31.5,y-31.5)<19)mask[y*width+x]=1
    const params=[0,0,Math.log(.6),i===8?0:-i*Math.PI/4,i===8?Math.PI/2:.15,0]
    const {matrix,eye}=camera(params,focal,width,height)
    views.push({width,height,mask,focal})
    solved.push({params,matrix,eye,error:0,confidence:1})
  }
  return {views,solved}
}

test('ring pitch, wraparound and overhead orientation are evaluated in capture coordinates',()=>{
  const {solved}=makeViews()
  solved[3].params[3]+=2*Math.PI
  solved[8].params[3]=.7
  solved[8].params[5]=-.7
  assert.ok(angles(solved).every(o=>!o.outlier))
  solved[1].params[4]-=1
  solved[3].params[3]+=.6
  solved[8].params[4]-=.7
  assert.deepEqual(angles(solved).flatMap((o,i)=>o.outlier?[i]:[]),[1,3,8])
})

test('even one reliable view can preserve an actual opening',()=>{
  const {views,solved}=makeViews()
  for(let y=29;y<35;y++)views[4].mask.fill(0,64*y+29,64*y+35)
  const {carving,alignment}=guard(views,solved,.7)
  assert.equal(alignment.excluded,null)
  assert.ok(alignment.checks[4].alone>0)
  const field=carve(carving,{size:21,extent:.7})
  assert.ok(field[(field.length-1)/2]<0)
  const two=carving.slice()
  two[6]={...two[4]}
  const {alone}=conflicts(two,.7,23)
  assert.equal(alone[4]+alone[6],0)
})

test('a single failed mask is excluded from pose, geometry and colour without reordering the other slots',()=>{
  const {views,solved}=makeViews()
  views[2].mask.fill(0,0,64*33)
  views[2].audit={unresolved:true}
  const {carving,projected,alignment}=guard(views,solved,.7)
  assert.equal(alignment.excluded,3)
  assert.equal(projected[2].confidence,0)
  assert.equal(carving.length,8)
  assert.ok(!carving.some(v=>v.mask===views[2].mask))
  assert.ok(Math.abs(projected[3].params[3]+3*Math.PI/4)<.1)
  const grid={size:15,extent:.7},field=carve(carving,grid)
  assert.ok(field[(field.length-1)/2]>0)
  for(const view of carving){
    const single=carve([view],grid)
    for(let i=0;i<field.length;i++)if(field[i]>0)assert.ok(single[i]>0)
  }
})

test('multiple unreliable views fail with source numbers instead of fabricating a model',()=>{
  const {views,solved}=makeViews()
  solved[0].params[3]+=.9
  solved[6].params[4]-=.9
  assert.throws(()=>guard(views,solved,.7),/1번.*7번/)
})

test('only grid specks are removed, larger disconnected pieces are reported',()=>{
  const mesh={
    positions:Float32Array.of(0,0,0, 1,0,0, 0,1,0, 1,1,0, 2,0,0, 2.01,0,0, 2,.01,0),
    indices:Uint32Array.of(0,1,2, 2,1,3, 4,5,6)
  }
  const {mesh:clean,removed}=checkSurface(mesh,.01)
  assert.equal(removed,1)
  assert.deepEqual(clean.indices,mesh.indices.slice(0,6))
  assert.deepEqual(clean.positions,mesh.positions.slice(0,12))
  assert.equal(checkSurface(clean,.01).mesh,clean)
  assert.throws(()=>checkSurface(mesh,.001),/큰 부품/)
})

test('a speck touching a single vertex does not belong to the shared-edge surface',()=>{
  const mesh={
    positions:Float32Array.of(0,0,0, 1,0,0, 0,1,0, 1,1,0, -.01,0,0, 0,-.01,0),
    indices:Uint32Array.of(0,1,2, 2,1,3, 0,4,5)
  }
  const {mesh:clean,removed}=checkSurface(mesh,.01)
  assert.equal(removed,1)
  assert.equal(clean.positions.length,12)
  assert.deepEqual(clean.indices,mesh.indices.slice(0,6))
})
