import assert from 'node:assert/strict'
import {cut,sourceFit,centerDetail} from '../dist/source-fit.js'
import {photoMesh} from '../dist/photo-mesh.js'
import {armorMode} from '../dist/armored.js'
const p={w:240,h:300,bounds:[10,10,220,280],mask:new Uint8Array(72000),raw:{data:new Uint8ClampedArray(288000)}}
for(let y=10;y<290;y++)for(let x=10;x<230;x++){
 const n=y*240+x
 p.mask[n]=1
 const c=x>105&&x<135&&y>68&&y<94?((x>>1)%2?223:50):25
 p.raw.data.set([c,c,c+9,255],4*n)
}
const m={index:0,x:120,neck:55,hip:151,knee:200,span:56,floor:290}
assert(centerDetail(p,m))
assert(m.neck>90&&m.neck<125)
const cuts={head:[[100,68],[140,68],[122,99]],chest:[[70,100],[170,100],[150,145],[96,142]]}
const views={0:[]},fit={type:'heavy'},issues=[{name:'head',k:0,i:0}]
assert.equal(sourceFit(views,{m,p,cuts},fit,issues),undefined)
assert.equal(issues.length,0)
assert.equal(cut(p,[[0,0]],'head'),undefined)
for(const {name,shape} of views[0]){
 assert.equal(shape.style,'source')
 assert(!armorMode({fit,[name]:{shape}},name))
 assert.equal(armorMode({fit,[name]:{shape,form:'heavy'}},name),'heavy')
 const mesh=photoMesh(name,0,{shape},150,148,142)
 const a=mesh.geometry.attributes.position
 assert(a.array.every(Number.isFinite))
 assert(mesh.material.map.image.width>=35)
 assert.equal(mesh.material.map.image.data[0],name==='chest'?25:shape.skin.rgba[0])
 mesh.geometry.computeBoundingBox()
 const {min,max}=mesh.geometry.boundingBox
 assert(max.z-min.z>80)
}
assert.equal(sourceFit(views,{p,m,cuts:{head:[[0,1]]}},fit,issues),'head')
console.log('Image contours, automatic neck, palette and manual override passed')
