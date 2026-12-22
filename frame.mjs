import assert from 'node:assert/strict'
import {measureFrame,bandPose,frameArtwork} from '../dist/frame.js'
import {comparison,comparisonBounds,referencePhoto} from '../dist/compare.js'
import {Motion} from '../dist/motion.js'
import {animate} from '../dist/rig.js'
import {plate} from '../dist/contour.js'
const m={x:300,neck:250,hip:420,knee:550,floor:750,span:89,wrists:[{x:170,v:1},{x:430,v:1}]}
const fit=measureFrame(m),other=measureFrame({...m,span:60,knee:510,hip:400})
for(const k of ['arm','span','leg','knee','torso'])assert.notEqual(fit[k],other[k])
assert.equal(fit.leg+fit.torso,890)
for(const t of [270,fit.torso,440]){
 const c=bandPose('chest',t),b=bandPose('belt',t),a=bandPose('core',t)
 assert(c.at>t)
 assert(a.at+a.height/2>c.at-c.height+.07*t)
 assert(b.at>a.at-a.height/2+.07*t)
 assert(b.at-b.height<0)
}
let made=0,draws=0
const ctx=new Proxy({
 createLinearGradient(){return {addColorStop(){}}},
 drawImage(c,...args){assert(c);assert(args.every(Number.isFinite));draws++},
 getImageData(){return {width:200,height:400}},putImageData(){}
},{get:(o,k)=>o[k]??((...args)=>assert(args.every(x=>typeof x==='string'||Number.isFinite(x))))})
globalThis.document={createElement:()=>{made++;return {getContext:()=>ctx}}}
let tint='#358946'
const make=frameArtwork(()=>({color:tint})),cache=make()
assert.equal(make(),cache);tint='#a7b8ce';assert.notEqual(make(),cache)
const parts={armature:true}
for(const n of ['upper','lower','thigh','shin','foot','cap','fist','head','chest','belt','core'])parts[n]=()=>{}
const model=i=>({parts,reverse:i>0&&i<4})
model.fit=()=>fit;model.frame=make
const before=made
for(let i=0;i<8;i++){
 const bearing=i*Math.PI/4,motor=new Motion(bearing),pos={x:0,z:0}
 for(let f=0;f<100;f++){
  if(f===15)motor.act('slash')
  motor.update(pos,1/60,{heading:bearing,speed:f<40?0:7})
  const feet=motor.feet.map(v=>({...v,side:v.k*108,forward:0,px:v.k*100,py:0}))
  animate(ctx,model,380,{...motor.pose(),feet,bearing,index:i,t:f/60,aim:0,recoil:0})
 }
}
assert.equal(made,before);assert(draws>800*5)
const shape={autoFit:[1.3,1],color:tint,paths:[[[0,0],[1000,0],[1000,1000],[0,1000]]]}
plate(['위팔',-43,-32,86,205],shape,0,null,1)(ctx)
assert.deepEqual(comparisonBounds(m,[300,250,100,500]).slice(0,2),[0,-964])
const ref=referencePhoto({m,p:{c:{},bounds:[20,30,560,720]}})
const toggle={setAttribute(){},parentElement:{}},slider={parentElement:{},value:51},out={}
let front=0
const compare=comparison(toggle,slider,out,()=>front++)
compare.update(ref);toggle.onclick();slider.oninput()
assert.equal(front,1);assert.equal(out.textContent,'51%')
compare.draw(ctx,350);const count=made;compare.draw(ctx,350);assert.equal(made,count)
compare.update(undefined);assert.equal(compare.active,false);assert(toggle.parentElement.hidden)
console.log('OK · joint measurements, torso overlap, sleeve, cached frame over 800 poses, registered overlay')
