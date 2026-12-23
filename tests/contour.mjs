import assert from 'node:assert/strict'
import {outline,isolate,brush,legRegions,plate} from '../dist/contour.js'
const mask=new Uint8Array(120*100)
for(let y=10;y<90;y++)for(let x=20;x<100;x++)if(x<45||x>=75||y<35||y>=65)mask[y*120+x]=1
mask[0]=1
const clean=isolate(mask,120,100),shape=outline(clean,120,100)
assert.deepEqual(shape.box,[20,10,80,80]);assert.equal(shape.paths.length,2)
assert.equal(shape.paths[0].length,4)
assert.equal(outline(new Uint8Array(12),3,4),null)
const rect=clean.slice()
brush(rect,120,100,[60,44],[60,60],18,1)
assert.equal(outline(rect,120,100).paths.length,1)
brush(rect,120,100,[58,0],[58,99],5,0)
assert.equal(outline(rect,120,100).paths.length,2)
assert.deepEqual(structuredClone(shape),shape)
for(const width of [100,180,340]){
 const mask=new Uint8Array(200*width)
 for(let i=106;i<200;i++)mask.fill(1,width*i+width/2-39,width*i+width/2-17)
 const found=legRegions({mask,w:width,bounds:[0,0,width,200]})
 for(const k of ['thigh','shin','foot'])assert.ok(Math.abs(found[k][0]*width-width/2+39)<3)
}
let draws=0
const g=new Proxy({createLinearGradient(){return {addColorStop(){}}},drawImage(){draws++}},{get:(o,k)=>o[k]||((...args)=>assert.ok(args.every(x=>typeof x==='string'||Number.isFinite(x))))})
globalThis.document={createElement:()=>({getContext:()=>g})}
for(const flip of [-1,1])for(let i=0;i<5;i++)plate(['어깨',-76,-80,152,169],shape,i,'#e4ecf7',flip)(g)
assert.equal(draws,10)
console.log('OK · holes, isolated noise, restore/erase, pose-dependent legs and projected plates')
