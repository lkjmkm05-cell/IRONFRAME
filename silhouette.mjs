import assert from 'node:assert/strict'
import {shells,splitRows} from '../dist/silhouette.js'
import {singlePart} from '../dist/parts.js'
import {photoMesh} from '../dist/photo-mesh.js'
import {forge} from '../dist/forge.js'
import {Raycaster,Vector3} from '../dist/t.js'
const square=(l,r)=>[[l,l],[r,l],[r,r],[l,r]]
const nested=shells([square(4,6),square(0,10).reverse(),square(2,8)])
assert.equal(nested.length,2)
assert.equal(nested[0].holes.length,1)
assert(!splitRows([square(0,10)]))
assert(splitRows([[[0,0],[3,0],[3,5],[6,5],[6,0],[9,0],[9,9],[0,9]]]))
const w=120,h=120
for(let variant=0;variant<30;variant++){
 const mask=new Uint8Array(w*h),data=new Uint8ClampedArray(w*h*4)
 const gap=20+variant,tip=16+variant%17,cx=28+variant,cy=73+variant%13
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(y<tip&&x>=gap&&x<80)continue
  if((x-cx)**2+(y-cy)**2<144)continue
  if(x>=94&&x<102)continue
  mask[y*w+x]=1;data.set([80+x,y+60,variant,255],4*(y*w+x))
 }
 const k=variant%2?1:-1
 const shape=singlePart({mask,raw:{data},w,h,bounds:[0,0,w,h]},'lower',k,0)[0].shape
 assert.equal(shells(shape.paths).length,2)
 assert.equal(shells(shape.paths)[0].holes.length,1)
 const mesh=photoMesh('lower',k,{shape,form:'free'},w,h,50)
 function hit(x,y){
  return new Raycaster(new Vector3(x-w/2,-y,500),new Vector3(0,0,-1)).intersectObject(mesh).length>0
 }
 assert(!hit(cx,cy),'opening covered')
 assert(!hit(98,50),'plates bridged')
 assert(hit(109,50),'detached plate missing')
 assert(!hit(gap+5,tip/2),'fork filled')
 assert(hit(gap-3,tip/2),'tip lost')
 assert(hit(cx+17,cy),'rim missing')
 assert(mesh.geometry.attributes.position.array.every(Number.isFinite))
 mesh.geometry.dispose();mesh.material.map.dispose();mesh.material.dispose()
 const unit=forge(structuredClone({photoOnly:true,fit:{},['lower'+k]:{shape}}))
 const part=unit.pieces['lower'+k]
 assert.equal(part.geometry.attributes.position.count,mesh.geometry.attributes.position.count)
 unit.dispose()
}
console.log('30 synthetic asymmetric masks: separated plates, forks, through holes, mirrored arm meshes and assembly passed')
