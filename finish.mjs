import assert from 'node:assert/strict'
import {surface} from '../dist/surface.js'
import {photoMesh} from '../dist/photo-mesh.js'
import {finish} from '../dist/finish.js'
// A one-pixel stripe must survive all three offsets of a 3:1 reduction.
for(let stripe=0;stripe<3;stripe++){
 const mask=new Uint8Array(36).fill(1),data=new Uint8Array(144).fill(255)
 for(let i=stripe;i<36;i+=6)data[i*4]=0
 const shape={box:[0,0,6,6]}
 surface(mask,{width:6,data},shape,false,2)
 assert.equal(shape.skin.rgba[0],170)
 assert.equal(shape.skin.rgba[4],255)
}
const mask=new Uint8Array(25).fill(1),data=new Uint8Array(100).fill(255)
const shape={box:[0,0,5,5],paths:[[[0,0],[1000,0],[1000,1000],[0,1000]]]}
const raw=new Uint8Array(200),ids=new Uint8Array(50)
for(let j=0;j<50;j++){
 ids[j]=j%2?2:1
 raw.set(j%2?[255,0,0,255]:[55,120,160,255],j*4)
}
surface(mask,{width:5,data},shape,false,5,{data:raw,width:10,mask:ids,id:1,x:0,y:0,sx:2,sy:1})
const s=shape.skin
assert.deepEqual([...s.rgba.slice(0,4)],[55,120,160,255])
for(let i=2;i<25;i+=5)s.rgba.set([30,75,115,255],4*i)
const copy=s.rgba.slice()
const a=photoMesh('gear',0,{shape,form:'free',detail:0},100,100,20)
const b=photoMesh('gear',0,{shape,form:'free',detail:100},100,100,20)
const texture=m=>m.material.map.image.data
assert.deepEqual(texture(a).slice(0,100),copy)
assert(texture(b)[48]<copy[48])
assert.equal(texture(b)[49]-texture(b)[48],45)
assert.deepEqual(s.rgba,copy)
assert.deepEqual(a.geometry.attributes.position.array,b.geometry.attributes.position.array)
s.rgba.fill(200);s.rgba[48]=3
const dest=s.rgba.slice()
finish(s,dest,5,0,100)
assert.deepEqual(dest,s.rgba)
