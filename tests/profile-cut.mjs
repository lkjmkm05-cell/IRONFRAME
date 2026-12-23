import assert from 'node:assert/strict'
import {profileCut} from '../dist/profile-cut.js'
import {classify} from '../dist/reconstruct.js'
import {plate} from '../dist/contour.js'
import {separate} from '../dist/separate.js'
for(const index of [2,6]){
 const dir=index===2?1:-1,w=360,h=600,mask=new Uint8Array(w*h)
 const m={side:true,index,x:180,neck:135,hip:285,knee:372,floor:585}
 for(let y=350;y<585;y++){
  for(let x=-35;x<=(y>=460&&y<=482?70:24);x++)mask[y*w+180+x*dir]=1
 }
 const p={mask,w,h}
 p.cutGuide=m.cut=profileCut(p,m)
 assert.equal(classify(m,180+dir*59,470),null)
 assert.equal(classify(m,180+dir*12,470),'shin')
 assert.equal(classify(m,180-dir*19,130),'cap')
 assert.notEqual(classify(m,180+dir*52,130),'cap')
 const selected=separate(p,[0,400,w,110],'shin',mask.slice(400*w,510*w),w,110)
 assert.equal(selected[70*w+180+dir*59],0)
 assert.equal(selected[70*w+180],1)
}
const g=new Proxy({createLinearGradient(){return {addColorStop(){}}}},{get:(o,k)=>o[k]||(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>g})}
function size(box){
 let result
 plate(['어깨',-76,-80,152,169],{box,paths:[[[0,0],[1000,0],[500,1000]]]},2,null,1,true)({drawImage(c,x,y){result=[c.width,c.height,x,y]}})
 return result
}
assert.deepEqual(size([0,0,35,95]),size([10,10,170,50]))
console.log('OK · both side profiles, connected boot removal, manual cleanup, fixed shoulder dimensions')
