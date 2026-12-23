import assert from 'node:assert/strict'
import {photoFrame,measuredWidth} from '../dist/proportions.js'
import {capture,delta} from '../dist/audit.js'
import {locate,proportions} from '../dist/reconstruct.js'
import {buildViews} from '../dist/multiview.js'
import {forge} from '../dist/forge.js'
import {fixture} from './fixture.js'
const w=360,h=400
for(const thickness of [22,30,38]){
 const mask=new Uint8Array(w*h),raw={data:new Uint8ClampedArray(w*h*4).fill(230)}
 function rect(x,y,a,b){for(let j=y;j<y+b;j++)mask.fill(1,j*w+x,j*w+x+a)}
 rect(160,25,40,55);rect(136,80,88,120)
 rect(132-thickness,81,thickness,148);rect(229,81,30,148)
 for(const x of [133,190])rect(x,200,38,184)
 const p={mask,w,h,raw,bounds:[132-thickness,25,127+thickness,359]}
 const m=locate(p,0),parts=buildViews({0:{p,m}}).views[0]
 const fit=proportions(m,parts),cfg={photoOnly:true,fit}
 for(const {name,k,shape} of parts)cfg[name+(k||'')]={shape}
 const before=forge(cfg)
 photoFrame(fit,m,parts)
 assert.equal(fit.fidelity,85)
 const after=forge(cfg)
 function width(mesh){
  const p=mesh.geometry.attributes.position,xx=[]
  for(let j=mesh.geometry.userData.shellStart;j<p.count;j++)xx.push(p.getX(j))
  return (Math.max(...xx)-Math.min(...xx))*mesh.scale.x
 }
 let count=0,old=0,now=0
 for(const {name,k,shape} of parts){
  const key=name+(k||''),target=measuredWidth(name,shape)
  if(!target||!before.pieces[key])continue
  const a=Math.abs(width(before.pieces[key])-target),b=Math.abs(width(after.pieces[key])-target)
  assert(b<=a+.001);old+=a;now+=b;count++
 }
 console.log(thickness,count,old,now)
 assert(count>=6&&now<old*.85)
 before.dispose();after.dispose()
 const current=await capture(cfg)
 assert(current.every(a=>a.some(Boolean)))
}
const f=fixture()
for(const k of [-1,1])Object.assign(f['shin'+k].shape,{autoFit:[.5,1],relativeHeight:k===1?.34:.21})
const a=await capture(f)
f.fit.fidelity=100
const b=await capture(f)
assert(delta(a[0],b[0])>.01)
f.fit.fidelity=0
assert.deepEqual(await capture(f),a)
assert(!measuredWidth('shin',{...f.shin1.shape,borrowed:true}))
