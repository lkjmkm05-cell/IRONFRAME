import assert from 'node:assert/strict'
import {surface} from '../dist/surface.js'
import {photoMesh} from '../dist/photo-mesh.js'
import {raster} from '../dist/solid-view.js'
import {Group} from '../dist/t.js'
import {outline} from '../dist/contour.js'
import {reflect} from '../dist/reconstruct.js'
function part(channel){
 const mask=new Uint8Array(1024),data=new Uint8ClampedArray(4096)
 for(let j=0;j<1024;j++){
  const x=j%32,y=j>>5
  if(x<4||x>27||y<2||y>29)continue
  mask[j]=1;data[4*j+channel]=245;data[4*j+3]=255
 }
 const shape=outline(mask,32,32)
 shape.panels=[]
 surface(mask,{data,width:32},shape)
 return shape
}
const front=part(0),back=part(2)
assert.equal(front.skin.W,24)
assert.equal(reflect(front).skin.flip,true)
const cfg=structuredClone({shape:front,views:{4:back,2:part(1)}})
const mesh=photoMesh('lower',0,cfg,150,150,125)
const group=new Group()
group.add(mesh);mesh.position.y=625
const render=raster(group,120)
for(const [angle,ch] of [[0,0],[Math.PI,2],[Math.PI/2,1]]){
 group.rotation.y=angle
 const img=render(350)
 assert(img[4*(60*120+60)+ch]>200)
}
for(const name of ['head','cap','upper','lower','shin','blade','pack']){
 const m=photoMesh(name,1,cfg,150,150,125)
 assert(m.geometry.attributes.uv.array.every(x=>x>=0&&x<=1))
 assert(m.geometry.attributes.position.array.every(Number.isFinite))
}
assert(!photoMesh('head',0,{shape:{}},150,150,125))
console.log('Photo crop, UV, directional colours, persistence and legacy fallback passed')
