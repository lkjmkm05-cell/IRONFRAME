import assert from 'node:assert/strict'
import {crown,helmet,breastplate} from '../dist/torso.js'
import {photoMesh} from '../dist/photo-mesh.js'
const skin={W:48,H:48,rgba:new Uint8Array(48*48*4).fill(180),
 rows:Array.from({length:48},(_,i)=>i<15?[.46,.54]:[0,1])}
const shape={skin,paths:[[[0,0],[70,0],[220,340],[780,340],[930,0],[1000,0],[960,490],[810,1000],[190,1000],[40,490]]]}
assert(crown(shape).tips.every(Boolean))
const panels=[]
const api={point:(p,i,u,v)=>({p,i,u,v}),quad:(a,b,c,d)=>panels.push([a,b,c,d]),tri(){}}
helmet(shape,[skin],true,api)
// Test the shared positions at the face/temple UV seams, from crown to chin.
for(let j=0;j<9;j++){
 const row=panels.slice(j*12,j*12+12)
 for(let i=0;i<12;i++){
  assert.deepEqual(row[i][3].p,row[(i+1)%12][0].p)
  assert.deepEqual(row[i][2].p,row[(i+1)%12][1].p)
 }
 assert(row[0][0].p[2]>row[3][0].p[2])
 assert(row[3][0].p[2]>row[6][0].p[2])
}
assert(panels[48][0].p[2]>panels[60][0].p[2])
panels.length=0
breastplate(245,174,175,[skin],api)
const depths=Array.from({length:6},(_,j)=>panels[14*j][0].p[2])
assert(depths[0]>80&&depths[1]>95)
assert(depths[0]<depths[1]&&depths[1]<=depths[2]&&depths[2]<=depths[3])
for(const name of ['head','chest']){
 const mesh=photoMesh(name,0,{shape},180,174,175,true)
 const {position,uv}=mesh.geometry.attributes
 assert(position.array.every(Number.isFinite))
 assert(uv.array.every(x=>x>=0&&x<=1))
 assert.equal(position.count,uv.count)
}
console.log('Integrated temples, brow relief, convex chest and narrow-neck fallback passed')
// In both pipelines, the leading edge is just below the sloped upper deck.
// It must stand proud of the collar, outer chest and abdominal joint.
for(const template of [undefined,{window:true,depth:1,slats:0},{depth:1.1,frame:true,slats:0}]){
 for(const height of [155,202,244]){
  panels.length=0
  breastplate(245,height,175,[{...skin,template}],api)
  const rim=panels.flat().map(v=>v.p).filter(([x])=>x===0)
  const leading=rim.reduce((a,b)=>a[2]>b[2]?a:b)
  assert(Math.abs((14-leading[1])/(height+24)-.335)<.001)
  assert(leading[2]>=175)
  assert(leading[2]-Math.max(...rim.filter(p=>p[1]>=14).map(p=>p[2]))>75)
  assert(leading[2]-Math.max(...rim.filter(p=>p[1]<=-height).map(p=>p[2]))>80)
 }
}
