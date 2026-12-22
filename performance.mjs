import assert from 'node:assert/strict'
import {Quality,thumbnail} from '../dist/performance.js'
import {photo} from '../dist/scan.js'
const q=new Quality()
function run(fps,seconds){let rate;for(let i=0;i<seconds*fps;i++)rate=q.sample(1000/fps)??rate;return rate}
assert.equal(run(25,1),25);assert.equal(q.level,0)
run(25,1);assert.equal(q.level,1)
run(25,2);assert.equal(q.level,2)
run(60,7);assert.equal(q.level,2)
run(60,2);assert.equal(q.level,1)
run(60,9);assert.equal(q.level,0)
q.set('eco');run(60,15);assert.equal(q.scale(3).actor,1)
q.set('high');run(25,15);assert.equal(q.scale(3).world,1.6)
q.set('auto');run(25,1);q.sample(1500);run(25,1);assert.equal(q.level,0)
let encodes=0
globalThis.document={createElement:()=>({getContext:()=>({drawImage(){}}),toDataURL(){encodes++;return this.width+'x'+this.height}})}
const p={w:600,h:800}
assert.equal(thumbnail(p),'120x160');thumbnail(p);assert.equal(encodes,1)
const w=80,h=80,bytes=new Uint8ClampedArray(w*h*4)
for(let i=0;i<w*h;i++){
 const x=i%w,y=Math.floor(i/w)
 bytes[i*4+3]=255
 if(x>=20&&x<60&&y>=20&&y<60)bytes[i*4]=45
}
globalThis.ImageData=class{constructor(data){this.data=data}}
globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData(){return {data:bytes}},putImageData(){}})})}
const pic=photo({width:w,height:h},'test')
for(let t=0;t<=160;t++){
 pic.cut(t)
 const visible=Math.fround(Math.sqrt(45**2*2.8))>t
 assert.equal(pic.mask.reduce((a,b)=>a+b,0),visible?1600:0)
}
console.log('OK · sustained load, recovery, manual modes, thumbnail cache and 161 mask thresholds')
