import assert from 'node:assert/strict'
import {Motion} from '../dist/motion.js'
import {measure,loadout,launchOffset,sweep} from '../dist/fit.js'
import {draft,drawKit} from '../dist/kit.js'
const root={h:400,bottom:400,j:draft({bounds:[0,0,400,400],w:400,h:400,mask:new Uint8Array(160000)}).joints,
 slices:Array.from({length:16},(_,i)=>({c:i,length:45,theta:0,x:0,y:0})),mount:[5,13],bend:[1,1]}
function walk(height,fps){
 const m=new Motion(),p={preview:true,x:0,z:0}
 const j=root.j.map(([x,y])=>[x,y>200?200+(y-200)*height:y])
 Object.assign(m,measure({...root,j}))
 let steps=0
 for(let i=0;i<fps*6;i++){
  const before=m.next
  m.update(p,1/fps,{speed:7})
  if(before!==m.next)steps++
 }
 return {steps,z:p.z}
}
for(const fps of [25,60,120]){
 const a=walk(.65,fps),b=walk(1.18,fps)
 assert(a.steps>b.steps);assert.equal(a.z,b.z)
}
assert.equal(loadout(root).shoot,-1);assert.equal(loadout(root).cut,1)
assert(sweep(.3)<-.99&&sweep(.74)>.99&&Math.abs(sweep(1))<1e-6)
const m=new Motion()
m.update({x:0,z:0},1/60)
const feet=m.feet.map(f=>({...f,px:f.x*200,py:0,forward:0}))
function render(roles,slash){
 const gear=loadout({...root,roles})
 const locations={}
 let xy
 const g=new Proxy({translate(x,y){xy=[x,y]},drawImage(i){locations[i]=xy}},{get:(o,k)=>o[k]||((...v)=>assert(v.every(Number.isFinite)))})
 drawKit(g,{main:{...root,gear},views:[]},300,{...m.pose(),feet,bearing:Math.PI/2,aim:slash?0:1,attack:slash,slash,recoil:0,t:0})
 for(const i of [0,1])assert.deepEqual(locations[14+i],locations[i?10:4])
 return locations
}
for(const time of [0,.3,.54,.74]){
 const a=render(['gun','blade'],time),b=render(['blade','gun'],time)
 assert.notDeepEqual(a[14],b[14]);assert.notDeepEqual(a[15],b[15])
}
const swapped=loadout(root,{...root,roles:['blade','gun']})
assert.equal(swapped.shoot,1);assert.equal(swapped.cut,-1)
assert(launchOffset(root,swapped.shoot,0).x>0)
assert(launchOffset(root,loadout(root).shoot,0).x<0)
assert.equal(loadout({...root,roles:['fixed','fixed']}).gun,-1)
assert.equal(loadout({...root,mount:[1,13]}).shoot,0)
console.log('OK · stride, speed, wrist anchors, swapped attacks and shot offsets')
