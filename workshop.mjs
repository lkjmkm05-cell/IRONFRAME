import assert from 'node:assert/strict'
import {builder,tones} from '../dist/workshop.js'
const rgb=new Uint8ClampedArray([10,23,64,255,255,255,255,0,10,23,64,255,240,0,0,255])
assert.deepEqual(tones(rgb),['#0a1740','#f00000'])
let count=0,offset,paint=0
const g={save(){},restore(){},translate(){},scale(){},drawImage(){paint++},getImageData(){return {data:rgb.slice()}},putImageData(im,x,y){offset=[x,y]}}
globalThis.document={createElement:()=>({getContext:()=>g})}
const iris=()=>({parts:{cap:()=>count++}}),red=()=>({parts:{head:()=>count+=10}})
const opt={series:'iris',w:100,h:100,x:0,y:0},blue={...opt,color:'#1479ed'}
const mod=builder(iris,red,(name,k)=>name==='head'?{...opt,series:'red'}:k===1?blue:{...opt,series:'off'})
for(let i=0;i<8;i++){
 const p=mod(i).parts
 p.cap(g,-1);p.cap(g,1);p.cap(g,1);p.head(g,0)
}
assert.deepEqual(offset,[0,0])
assert.equal(count,88)
assert.equal(paint,16)
console.log('OK · palette, mirrored mounts, paint origin, cache and mixed armor')
