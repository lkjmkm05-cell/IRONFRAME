import assert from 'node:assert/strict'
import {fixture} from './fixture.js'
import {forge} from '../dist/forge.js'
import {animate} from '../dist/rig.js'
import {Motion} from '../dist/motion.js'
import {restoreShins} from '../dist/lower-plate.js'
import {jointBench} from '../dist/joints.js'
import {Vector3} from '../dist/t.js'
const cfg=fixture(),fit=cfg.fit
Object.assign(fit,{rigid:true,join:100,clearance:150})
const g={save(){},restore(){},translate(){},scale(){},rotate(){}}
for(const ratio of [.32,.5,.68]){
 fit.knee=ratio;fit.elbow=1-ratio
 const unit=forge(cfg)
 for(let i=0;i<=40;i++)for(const mode of ['pace','kick','attack','guard','dash','air','slash','aim']){
  const t=i/40,phase=t*Math.PI*2
  const feet=[-1,1].map(k=>({k,side:k*110,forward:k*140*Math.cos(phase),lift:Math.max(0,k*50*Math.sin(phase)),px:0,py:0}))
  animate(g,{fit:()=>fit},1168,{...new Motion().pose(),feet,index:0,bearing:phase,t,aim:0,recoil:0,phase,[mode]:t,solid:pose=>{
   unit.update(pose)
   function check(a,b,key,length){
    const o=unit.pieces[key],end=new Vector3(0,-o.userData.length*o.scale.y,0).applyQuaternion(o.quaternion).add(o.position)
    assert(Math.abs(o.scale.y*o.userData.length-length)<1e-6)
    assert(end.distanceTo(new Vector3(...b.xyz))<1e-6)
    assert(o.position.distanceTo(new Vector3(...a.xyz))<1e-6)
   }
   for(const a of pose.arms){
    check(a.shoulder,a.elbow,'upper'+(-a.k),2*fit.arm*fit.elbow)
    check(a.elbow,a.wrist,'lower'+(-a.k),2*fit.arm*(1-fit.elbow))
   }
   for(const l of pose.legs){
    check(l.hip,l.knee,'thigh'+(-l.k),fit.leg*fit.knee)
    check(l.knee,l.ankle,'shin'+(-l.k),fit.leg*(1-fit.knee))
   }
  }})
 }
 unit.dispose()
}
const lab=jointBench(cfg,100)
for(const mode of ['walk','dash'])assert.notDeepEqual(lab.draw(mode,0,1,100).slice(),lab.draw(mode,.65,1,100))
lab.dispose()
const w=200,h=300,mask=new Uint8Array(w*h),data=new Uint8Array(w*h*4).fill(210),owner=mask.slice()
const items=[{name:'shin',x:70,y:205,tilt:0,k:1},{name:'foot',x:70,k:1}]
const p={w,h,mask,raw:{data}},m={floor:290,neck:40,knee:160,index:0}
for(let y=160;y<259;y++){
 for(let x=58;x<82;x++)data.set([194,196,196,255],4*(y*w+x))
 for(let x=61;x<66;x++)mask[y*w+x]=owner[y*w+x]=1
}
assert.equal(restoreShins({...p,editedMask:true},m,items,owner),0)
assert(restoreShins(p,m,items,owner)>900)
assert.equal(owner[200*w+79],1)
assert.equal(owner[200*w+84],0)
console.log('984 poses, joint endpoints, pale shin, ground isolation, walking and boost previews passed')
const {toeRegion}=await import('../dist/lower-plate.js')
const src={w,h,mask:new Uint8Array(w*h),raw:{data:new Uint8ClampedArray(w*h*4).fill(168)}}
const grid={items:[{name:'foot',x:75,k:1},{name:'shin',x:75,k:1}],owner:new Uint8Array(w*h)}
const bootPose={...m,x:115}
assert(!toeRegion(src,bootPose,grid,1))
for(let y=252;y<286;y++)for(let x=28;x<74;x++){
 const i=y*w+x;src.mask[i]=1;src.raw.data.set([40,160,220,255],4*i)
 if(y<257)grid.owner[i]=2
}
const found=toeRegion(src,bootPose,grid,1)
assert.equal(found.owner[260*w+50],1)
assert.equal(found.owner[253*w+50],2)
assert.equal(grid.owner[260*w+50],0)
