import assert from 'node:assert/strict'
import {singlePart} from '../dist/parts.js'
import {forge} from '../dist/forge.js'
import {raster} from '../dist/solid-view.js'
import {Vector3,Box3} from '../dist/t.js'
import {writeFileSync} from 'node:fs'
function crop(w,i,span=()=>[0,1]){
 const h=100,mask=new Uint8Array(w*h),data=new Uint8ClampedArray(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const [a,b]=span(y/h)
  if(x/w<a||x/w>=b)continue
  mask[y*w+x]=1
  data.set([i*31+12,24+Math.round(197*x/w),120,255],4*(y*w+x))
 }
 return singlePart({mask,w,h,bounds:[0,0,w,h],raw:{data}},'lower',-1,i)[0].shape
}
const front=crop(64,0)
function build(views,multi=true,id='lower-1',shape=front){
 const u=forge({photoOnly:true,fit:{multi},[id]:{shape,views}})
 const mesh=u.pieces[id],geo=mesh.geometry,p=geo.attributes.position
 const pts=[]
 for(let i=geo.userData.shellStart;i<p.count;i++)pts.push(new Vector3().fromBufferAttribute(p,i).multiply(mesh.scale))
 const size=new Box3().setFromPoints(pts).getSize(new Vector3())
 assert(geo.attributes.uv.array.every(Number.isFinite))
 assert(pts.every(v=>v.toArray().every(Number.isFinite)))
 const out={pts,size,uv:geo.attributes.uv.array.slice()}
 u.dispose()
 return out
}
const side=crop(56,2),wide=crop(90,2)
const baseline=build({2:side},false),next=build({2:side})
const xy=o=>o.pts.map(p=>[p.x,p.y])
assert.deepEqual(xy(baseline),xy(next))
const err=o=>Math.abs(o.size.z/o.size.y-.56)
console.log('side',err(baseline),err(next))
assert(err(next)<err(baseline))
assert(next.size.z<build({2:wide}).size.z)
assert.deepEqual(build({}),build({},false))
assert.deepEqual(build({2:{...side,borrowed:true}}),build({}))
assert.deepEqual(build({2:side,6:side}),next)
const a=build({1:crop(49,1)}),b=build({7:crop(49,7)})
assert.deepEqual(xy(a),xy(b))
assert(a.pts.some((p,i)=>Math.abs(p.z-b.pts[i].z)>1))
function render(id,mode){
 const views={}
 for(let i=1;i<8;i++)views[i]=crop(i%2?84:64,i)
 const u=forge({photoOnly:true,fit:{multi:mode},[id]:{shape:front,views}})
 const mesh=u.pieces[id],g=mesh.geometry
 g.computeBoundingBox()
 const center=g.boundingBox.getCenter(new Vector3()).multiply(mesh.scale)
 mesh.position.copy(center).negate()
 u.root.position.y=565
 const paint=raster(u.root,160)
 const centerColors=[]
 for(let i=0;i<8;i++){
  u.root.rotation.y=i*Math.PI/4
  const bytes=paint(210)
  if(process.env.PREVIEW)writeFileSync('/tmp/'+id+Number(mode)+i+'.rgba',bytes)
  const sample=x=>bytes.slice((80*160+x)*4,(80*160+x)*4+3)
  centerColors.push([...sample(80)])
  if(mode){
   assert(Math.abs(sample(80)[0]*120/sample(80)[2]-(i*31+12))<5,id+' view '+i)
   assert(sample(95)[1]>sample(65)[1],id+' flipped '+i)
  }
 }
 console.log(id,mode,centerColors.map(c=>c[0]))
 u.dispose()
}
for(const id of ['lower-1','chest','head','cap-1']){
 render(id,false);render(id,true)
}
// Known elliptical sections at five aspect ratios, with eight independent
// views. The expected orthographic breadth is sqrt((x cos)^2+(z sin)^2).
let oldError=0,newError=0
for(const depth of [40,55,70,90,115]){
 const views={}
 for(let i=1;i<8;i++){
  const yaw=i*Math.PI/4
  views[i]=crop(Math.round(Math.hypot(64*Math.cos(yaw),depth*Math.sin(yaw))),i)
 }
 const delta=mode=>{
  const {size}=build(views,mode)
  return Math.abs(size.z/size.y-depth/100)
 }
 const prev=delta(false),now=delta(true)
 console.log(depth,prev,now)
 oldError+=prev;newError+=now
}
assert(newError<oldError*.65)
