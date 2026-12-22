import assert from 'node:assert/strict'
import {separate,pickRegion} from '../dist/separate.js'
import {Motion,stridePitch} from '../dist/motion.js'
const w=80,h=80,rect=[0,0,w,h],paint=new Uint8Array(w*h),alpha=paint.slice()
for(let y=5;y<75;y++)alpha.fill(1,y*w+18,y*w+56)
alpha.fill(1,w*40+55,w*40+79)
const p={w,linked:{paint}}
const clean=separate(p,rect,'lower',alpha,w,h)
assert.equal(clean[40*w+72],0);assert.equal(clean[40*w+42],1)
for(let y=10;y<60;y++)paint.fill(15,y*w+26,y*w+35)
const noSword=separate(p,rect,'lower',alpha,w,h)
assert.equal(noSword[40*w+28],0)
assert.equal(separate(p,rect,'blade',alpha,w,h)[40*w+28],1)
const data=new Uint8ClampedArray(w*h*4)
for(let i=0;i<w*h;i++)data.set(i%w<35||i%w>60?[18,150,77,255]:[220,211,202,255],i*4)
const raw={width:w,height:h,data},mask=new Uint8Array(w*h).fill(1)
for(const fill of [0,1]){
 assert.equal(pickRegion(mask,raw,20,20,40,fill),35*h)
 assert.equal(mask[25],fill);assert.equal(mask[65],1)
}
for(const fps of [25,30,60,90,120]){
 const m=new Motion(),pos={x:0,z:0,preview:true}
 let checked=0
 for(let i=0;i<4*fps;i++){
  const landed=m.feet.map(f=>f.u!=null?f.landing:null)
  m.update(pos,1/fps,{speed:i<fps*3?7:0,heading:i<fps?0:1.2})
  m.feet.forEach((f,j)=>{
   if(landed[j]&&f.u==null){assert.equal(f.x,landed[j].x);assert.equal(f.z,landed[j].z);checked++}
   if(!f.lift)assert.equal(stridePitch(f.u,false),0)
  })
 }
 assert(checked>4)
}
assert(stridePitch(.25,false)<0&&stridePitch(.75,false)>0)
console.log('OK · weapon exclusion, color boundaries, 25–120 fps landings')
