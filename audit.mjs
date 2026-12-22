import {fixture} from './fixture.js'
import {capture,delta} from '../dist/audit.js'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
const file=new URL('./v53-masks.gz',import.meta.url)
const frames=[]
for(const span of [114,148,198]){
 const cfg=fixture()
 cfg.fit.span=span
 cfg.fit.leg=382+span
 cfg.fit.torso=890-cfg.fit.leg
 frames.push(...await capture(cfg))
}
const masks=Buffer.concat(frames.map(a=>Buffer.from(a.filter((v,i)=>i%4===3))))
if(process.argv.includes('--record'))writeFileSync(file,gzipSync(masks))
const ref=gunzipSync(readFileSync(file))
assert.equal(ref.length,masks.length)
for(let i=0;i<24;i++){
 for(let y=0;y<224;y+=16){
  const start=(i*224+y)*224,end=start+16*224
  let count=0
  for(let j=start;j<end;j++)count+=masks[j]!==ref[j]
  assert(count<=4,'Changed silhouette, pose '+i+' row '+y+': '+count)
 }
}
assert(delta(frames[0],frames[0])===0)
assert(delta(frames[0],frames[16])>.1)
console.log('24 silhouette comparisons passed')
