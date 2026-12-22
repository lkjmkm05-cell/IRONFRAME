import assert from 'node:assert/strict'
import {topMask,frontUp,measureTop,shoulderBand} from '../dist/top.js'
function sample(vertical){
 const w=280,h=360,mask=new Uint8Array(w*h).fill(1),data=new Uint8ClampedArray(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=Math.abs(x-w/2)
  const fin=vertical&&y>70&&y<200&&Math.abs(u-(205-y)*.43)<10
  const body=vertical?u<68&&y>185&&y<228:u<30&&y>156&&y<247
  const wing=!vertical&&y>142&&y<155+Number(x<140)*9
  data.set(fin?[12,72,43,255]:body||wing?[15,114,205,255]:[188,162,135,255],(y*w+x)*4)
 }
 return {w,h,mask,raw:{data},bounds:[0,0,w,h]}
}
const tail=topMask(sample(false)),fins=topMask(sample(true))
assert(frontUp(tail))
assert(!frontUp(fins))
assert(shoulderBand(fins).bounds[3]<fins.bounds[3]/2)
assert(measureTop(fins).finReach>50)
assert.equal(measureTop(tail,true)[1].span,1)
const a=measureTop(tail,true),b=measureTop(tail,false)
assert.equal(a[-1].depth,b[1].depth)
assert(a[1].sweep*b[-1].sweep<0)
console.log('Background, front orientation, fin isolation and clipped tips passed')
