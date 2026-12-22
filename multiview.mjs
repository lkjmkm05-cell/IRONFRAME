import assert from 'node:assert/strict'
import {reconcile,buildViews,references} from '../dist/multiview.js'
import {locate,partition} from '../dist/reconstruct.js'
import {plate} from '../dist/contour.js'
const plateOf=(name,k,width=.14,height=.15,color='#bebebe')=>({name,k,measure:{width,height,fill:.7},shape:{color,panels:[],paths:[[[0,0],[880,80],[580,1000]]],box:[0,0,30,40]}})
const front=[plateOf('cap',1),plateOf('cap',-1),plateOf('head',0)]
const raw={0:front,1:[plateOf('cap',1,.12,.14),plateOf('cap',-1,.019),plateOf('head',0,.13,.14,'#131313')]}
const {views,issues}=reconcile(raw)
assert.deepEqual(issues,[{i:1,name:'cap',k:-1}])
assert.equal(views[1][2].shape.color,'#131313')
assert.equal(views[1][1].shape.autoFit[0],.14/.15)
assert(views[1][0].shape.autoFit[1]>views[1][1].shape.autoFit[1])
assert(!reconcile(raw,true).views[1].some(a=>a.k===-1))
assert.equal(reconcile({0:front,7:[front[2]]}).views[7].length,3)
assert(!front[0].shape.autoFit)
assert.equal(references({0:front},1).get('cap:1').width,.14)
const w=360,h=400,mask=new Uint8Array(w*h),data=new Uint8ClampedArray(w*h*4)
function rect(x,y,a,b,c){
 for(let v=y;v<y+b;v++)for(let u=x;u<x+a;u++){mask[v*w+u]=1;data.set([...c,255],4*(v*w+u))}
}
rect(160,25,40,55,[100,100,100]);rect(136,80,88,120,[0,0,20])
for(const x of [101,229]){
 rect(x,81,30,148,[0,100,0])
 rect(x,73,30,30,[210,220,220])
}
for(const x of [133,190])rect(x,200,38,184,[120,130,140])
const p={mask,w,h,raw:{data},bounds:[101,25,158,359]}
const m=locate(p,0),grid=partition(p,m)
for(const [x,y,name] of [[114,82,'cap'],[242,82,'cap'],[175,90,'chest'],[180,52,'head']]){
 assert.equal(grid.items[grid.owner[y*w+x]-1].name,name)
}
const sources=Array.from({length:8},(_,i)=>({p,m:locate(p,i)}))
const result=buildViews(sources)
assert.equal(Object.keys(result.views).length,8)
let size
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
plate(['어깨',-76,-80,152,169],views[1][0].shape,1,null,1,true)({drawImage(c){size=(c.width-24)/(c.height-24)}})
assert(Math.abs(size-.12/.14)<.01)
console.log('OK · 8 views, color boundaries, occlusion, perspective, aspect ratio, partial preservation')
