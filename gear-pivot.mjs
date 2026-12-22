import assert from 'node:assert/strict'
import {forge} from '../dist/forge.js'
import {proposals,detach} from '../dist/equipment.js'
import {jointFor} from '../dist/gear-joint.js'
import {gearMap} from '../dist/gear-map.js'
const w=320,h=230,mask=new Uint8Array(w*h),data=new Uint8ClampedArray(4*w*h).fill(255)
const p={w,h,mask,raw:{data},bounds:[0,0,w,h]},m={x:160,span:42,neck:53,floor:230}
const plate=(a,b,c,d)=>{for(let i=c;i<d;i++)mask.fill(1,i*w+a,i*w+b)}
plate(120,200,20,230);plate(0,120,16,65)
assert.deepEqual(proposals(p,m,'basic'),{})
plate(200,320,21,61)
const boxes=proposals(p,m,'basic')
assert.deepEqual(Object.keys(boxes),['wing1','wing-1'])
const {p:q,gear,failed}=detach(p,m,boxes)
assert.deepEqual(failed,[])
assert(mask[w*32+10]&&!q.mask[w*32+10]&&q.mask[w*32+160])
assert.notEqual(gear.wing1.size,gear['wing-1'].size)
const shape=gear.wing1.shape
gear.fist1={shape,pivot:[.8,.33],angle:75,size:120}
const fit={span:170,rigid:true}
assert(jointFor('wing1',gear.wing1,fit).w>440)
for(const photoOnly of [false,true]){
 const unit=forge({fit,gear,photoOnly})
 const gun=unit.root.getObjectByName('gear-fist1')
 const wing=unit.root.getObjectByName('gear-wing1')
 function pose(dash){
  const arms=[-1,1].map(k=>({k,b:dash,shoulder:{xyz:[k*170,300,0]},elbow:{xyz:[k*170,150,0]},wrist:{xyz:[k*170,0,200*dash]}}))
  unit.update({arms,legs:[],state:{bearing:0,t:0,fall:0,debris:0,dash,hit:0},center:0,lean:0,mirror:1,torso:360,near:1,slash:0})
  assert(gun.visible&&wing.visible)
  const wrist=unit.pieces.fist1
  if(wrist){
   const grip=gun.position.clone().sub(wrist.position).applyQuaternion(wrist.quaternion.clone().invert())
   assert(grip.distanceTo(grip.clone().set(0,-38,16))<1e-5)
  }
  return [wing.position.clone(),wing.quaternion.clone(),gun.position.clone()]
 }
 const a=pose(0),b=pose(1)
 assert(a[0].distanceTo(b[0])<1e-6)
 assert(Math.abs(a[1].angleTo(b[1])-12*Math.PI/180)<1e-6)
 assert(a[2].distanceTo(b[2])>120)
 unit.dispose()
}
let result
globalThis.ImageData=class{}
const canvas={width:560,height:300,getBoundingClientRect:()=>({left:20,top:40,width:280,height:150}),getContext:()=>new Proxy({},{get:()=>()=>{}})}
globalThis.document={createElement:()=>({...canvas})}
gearMap(canvas,p=>result=p)('fist1',gear.fist1,fit)
canvas.onclick({clientX:160,clientY:115})
assert.deepEqual(result,[.5,.5])
