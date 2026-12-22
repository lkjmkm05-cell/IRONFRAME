import assert from 'node:assert/strict'
import {forge} from '../dist/forge.js'
import {registerViews} from '../dist/registration.js'
import {singlePart} from '../dist/parts.js'
function photo(w=60,h=100,edges=()=>[0,1]){
 const data=new Uint8ClampedArray(w*h*4).fill(255)
 const mask=Uint8Array.from({length:w*h},(_,i)=>{
  const x=i%w,[l,r]=edges(Math.floor(i/w)/h)
  return +(x>=l*w&&x<r*w)
 })
 return singlePart({w,h,mask,raw:{data},bounds:[0,0,w,h]},'lower',-1,0)[0].shape
}
const front=photo(),thin=photo(40),thick=photo(100)
function build(views,name='lower-1',shape=front){
 const cfg={photoOnly:true,fit:{},[name]:{shape,views}}
 const model=forge(structuredClone(cfg)),mesh=model.pieces[name]
 const points=mesh.geometry.attributes.position.array.slice()
 assert(points.every(Number.isFinite))
 for(let i=0;i<points.length;i+=3){
  points[i]*=mesh.scale.x;points[i+2]*=mesh.scale.z
 }
 model.dispose()
 return points
}
const extent=(a,k)=>{const v=a.filter((_,i)=>i%3===k);return Math.max(...v)-Math.min(...v)}
const x=build({2:thin}),y=build({2:thick}),both=build({2:thin,6:thick})
assert(extent(x,2)<extent(both,2)&&extent(both,2)<extent(y,2))
assert.deepEqual(both,build({2:thick,6:thin}))
assert.deepEqual(x,build({2:photo(80,200)}))
assert.deepEqual(x,build({2:thin,6:{...thick,borrowed:true}}))
assert.deepEqual(build({}),build({2:photo(220)}))
const right=photo(80,100,t=>t<.4?[.25,1]:[0,1])
const left=photo(80,100,t=>t<.4?[0,.75]:[0,1])
assert.deepEqual(build({2:right}),build({6:left}))
assert.notDeepEqual(build({2:right}),build({2:left}))
const rear=build({4:right}),plain=build({})
let changed=0
for(let j=0;j<plain.length;j+=3){
 assert.equal(plain[j+2],rear[j+2])
 if(plain[j+2]>=0)assert.equal(plain[j],rear[j])
 if(plain[j]!==rear[j])changed++
}
assert(changed>0)
assert.notDeepEqual(build({1:thin}),build({1:thick}))
assert.equal(registerViews('lower',{shape:front,views:{2:thin,6:thin}}).length,1)
for(const piece of ['chest','head','upper1','cap1','lower-1','thigh1','shin-1','foot1']){
 const a=build({2:thin},piece),b=build({2:thick},piece)
 assert(extent(a,2)<extent(b,2),piece)
}
console.log('Measured side thickness, rear taper, mirrored profiles, scale, diagonal and duplicate rejection passed')
