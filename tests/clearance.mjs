import assert from 'node:assert/strict'
import {forge} from '../dist/forge.js'
import {animate} from '../dist/rig.js'
import {Motion} from '../dist/motion.js'
import {raster} from '../dist/solid-view.js'
import {Box3,Vector3} from '../dist/t.js'
import {singlePart} from '../dist/parts.js'
import {writeFileSync} from 'node:fs'
function plate(w,h,color){
 const data=new Uint8ClampedArray(w*h*4),mask=new Uint8Array(w*h)
 for(let j=0;j<w*h;j++){
  const x=j%w/w,y=(j/w|0)/h
  if(Math.abs(x-.5)>.38+.12*Math.sin(y*Math.PI))continue
  mask[j]=1;data.set([...color,255],j*4)
 }
 return {shape:singlePart({w,h,mask,raw:{data},bounds:[0,0,w,h]},'chest',0,0)[0].shape}
}
const white=[181,190,199],blue=[47,104,173]
const cfg={photoOnly:true,head:plate(75,96,white),chest:plate(140,108,blue),core:plate(80,80,[54,74,87]),belt:plate(150,80,white)}
cfg.chest.shape.sourceSize=[300,236]
for(const k of [-1,1])for(const [n,w,h] of [['cap',150,104],['upper',69,120],['lower',75,130],['fist',70,70],['thigh',100,190],['shin',110,220],['foot',110,70]])cfg[n+k]=plate(w,h,n==='cap'||n==='foot'?blue:white)
for(const torso of [290,360,420])for(const seams of [0,100]){
 const fit={torso,leg:890-torso,arm:162,span:148,seams}
 const unit=forge({...cfg,fit})
 const pose=(bearing,action={})=>animate(new Proxy({},{get:()=>()=>{}}), {fit:()=>fit},1168,{...new Motion(bearing).pose(),feet:[-1,1].map(k=>({k,lift:0,side:k*118,forward:0,px:0,py:0})),index:0,bearing,t:0,aim:0,recoil:0,...action,solid:unit.update})
 pose(0);unit.root.updateMatrixWorld(true)
 const bounds=n=>{const obj=unit.pieces[n],geo=obj.geometry,b=new Box3();for(let i=geo.userData.shellStart;i<geo.attributes.position.count;i++)b.expandByPoint(new Vector3().fromBufferAttribute(geo.attributes.position,i).applyMatrix4(obj.matrixWorld));return b}
 const waist=bounds('chest').min.y-bounds('belt').max.y
 if(seams){
  assert(waist>torso*.18)
  assert(bounds('core').max.y>=bounds('chest').min.y)
  assert(bounds('core').min.y<=bounds('belt').max.y)
  assert(bounds('upper1').min.y>bounds('lower1').max.y)
  assert(bounds('thigh1').min.y>bounds('shin1').max.y)
  assert(unit.root.getObjectByName('knee1'))
 }else assert(!unit.root.getObjectByName('knee1'))
 if(torso===360&&process.env.RENDER_CHECK)writeFileSync('/tmp/view'+seams+'.rgba',raster(unit.root,400)(1280))
 for(let i=0;i<8;i++)for(const action of [{pace:1},{attack:.5},{kick:.5},{guard:1}]){
  pose(i*Math.PI/4,action);unit.root.updateMatrixWorld(true)
  for(const obj of unit.root.children)assert(obj.matrixWorld.elements.every(Number.isFinite))
 }
 unit.dispose()
}
console.log('Seam clearance, torso overlap, retained hinges, 8 bearings and four actions passed')
