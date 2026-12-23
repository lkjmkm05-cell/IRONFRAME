import assert from 'node:assert/strict'
import {draft,split,bones,drawKit} from '../dist/kit.js'
import {Motion} from '../dist/motion.js'
for(const w of [95,150,220]){
 const h=165,p={bounds:[0,0,w,h],w,h,mask:new Uint8Array(w*h).fill(1)}
 const d=draft(p)
 assert.equal(d.joints.length,19)
 d.paint[100]=15;d.paint[101]=16;p.mask[102]=0
 const {ids,count}=split(p,d)
 assert.equal(ids[102],0);assert(count.every(n=>n>0))
 assert.equal(count.reduce((a,b)=>a+b),w*h-1)
 let calls=0
 const g=new Proxy({drawImage(){calls++}},{get:(o,k)=>o[k]||((...v)=>assert(v.every(Number.isFinite)))})
 const main={j:d.joints,h,bottom:h,bend:[-1,1],mount:[5,1],slices:count.map?Array.from(count,()=>({length:25,theta:.1,x:0,y:0})):[]}
 const m=new Motion(),pos={x:0,z:0}
 m.stance=[.33,.81]
 for(let i=0;i<480;i++){
 if(i%120===0)m.act(['kick','punch','fall','break'][i/120])
 m.update(pos,1/60,{speed:4,heading:i*.05})
 const feet=m.feet.map(f=>({...f,px:(f.x-pos.x)*200,py:(f.z-pos.z)*40,forward:(f.z-pos.z)*200}))
 calls=0
 drawKit(g,{main,views:[main]},300,{...m.pose(),feet,bearing:i*.05,aim:0,recoil:0,t:i/60})
 assert.equal(calls,16)
 }
 console.log('OK',w,h)
}
