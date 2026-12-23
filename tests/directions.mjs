import assert from 'node:assert/strict'
import {directions,projection,atView,setShape,prepare,suggestRegion,panels} from '../dist/directions.js'
import {outline} from '../dist/contour.js'
const front={name:'front'},legacy={shape:front,series:'iris'}
let opt=legacy
for(let i=1;i<8;i++)opt=setShape(opt,i,{name:directions[i]})
assert.equal(legacy.views,undefined)
opt=structuredClone(opt)
for(let i=1;i<8;i++){
 assert.equal(projection(opt,i).shape.name,directions[i])
 assert.equal(projection(opt,i).reverse,i<4)
 const removed=setShape(opt,i,null)
 assert.equal(projection(removed,i).shape.name,'front')
 assert.equal(atView(opt,i).name,directions[i])
}
assert.equal(setShape(opt,0,null).views[4].name,'후면')
const p={w:200,h:400,bounds:[10,20,180,360],mask:new Uint8Array(80000).fill(1)}
for(const i of [2,6]){
 prepare(p,i)
 for(const name of ['head','chest','cap','lower','belt','thigh','shin','foot']){
  const [x,y,w,h]=suggestRegion(p,i,name,false)
  assert(x>=0&&y>=0&&w>0&&h>0&&x+w<=p.w&&y+h<=p.h)
 }
}
const mask=new Uint8Array(1600).fill(1),raw={width:40,height:40,data:new Uint8ClampedArray(6400)}
for(let i=0;i<1600;i++)raw.data.set(i%40<10?[0,164,83,255]:[255,255,255,255],i*4)
const shape=outline(mask,40,40)
const paint=panels(mask,raw,shape,false,outline)
assert.equal(shape.color,'#ffffff');assert.equal(paint[0].color,'#00a453')
assert.equal(Math.max(...paint[0].paths[0].map(v=>v[0])),250)
console.log('OK · 8 views, independent removal, fallback, side crops, two-tone panels')
