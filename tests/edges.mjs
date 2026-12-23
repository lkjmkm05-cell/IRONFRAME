import assert from 'node:assert/strict'
import {alignEdges} from '../dist/edges.js'
import {linkView,split,draft} from '../dist/kit.js'
const w=60,h=60
for(const horizontal of [true,false])for(const offset of [-4,4]){
 const ids=new Uint8Array(w*h),raw=new Uint8ClampedArray(w*h*4)
 for(let i=0;i<ids.length;i++){
  const v=horizontal?i%w:i/w|0
  ids[i]=v<30?3:6
  raw[i*4]=v<30+offset?20:150
 }
 const out=alignEdges(ids,w,h,raw,300)
 out.forEach((v,i)=>assert.equal(v,raw[i*4]===20?3:6))
 raw.fill(0);assert.deepEqual(alignEdges(ids,w,h,raw,300),ids)
}
const p={w,h,mask:new Uint8Array(w*h).fill(1),bounds:[0,0,w,h],raw:{data:new Uint8Array(w*h*4)}}
const d=draft(p)
d.paint[900]=15
assert.equal(split(p,d).ids[900],15)
const root={h:400,slices:Array.from({length:16},()=>({area:100}))}
const view={h:800,slices:root.slices.map(()=>({area:400})),borrow:[]}
view.slices[3].area=40
assert.equal(linkView(root,view).slices[3],null)
view.borrow[3]='photo'
assert.equal(linkView(root,view).slices[3],view.slices[3])
view.profile=2;view.borrow[2]='base'
const linked=linkView(root,view)
assert(!linked.slices[2]&&!linked.slices[8])
assert(view.slices[2]&&linked.slices[14])
console.log('OK · edge alignment, paint priority, occlusion and overrides')
