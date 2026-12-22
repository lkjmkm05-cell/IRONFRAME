import assert from 'node:assert/strict'
import {traceTips,paleTips,crownField} from '../dist/crown-detail.js'
import {photoMesh} from '../dist/photo-mesh.js'
const w=300,h=500,data=new Uint8ClampedArray(w*h*4).fill(255)
const p={w,h,raw:{data},mask:new Uint8Array(w*h)}
const m={x:150,index:0,neck:112,floor:470}
const owner=new Uint8Array(w*h),grid={items:[{name:'head'},{name:'cap'}],owner}
function setup(pale){
 owner.fill(0)
 data.fill(pale?210:255)
 for(let k=0;k<38;k++){
  const i=(87-Math.round(k*.48))*w+150+k
  for(let j=0;j<3;j++){
   data.set(pale?[226,226,226,255]:[80,110,20,255],4*(i+j*w))
   if(k<15)owner[i+j*w]=1
  }
  if(pale)data.set([194,194,194,255],4*(i+3*w))
 }
 owner[69*w+187]=2
}
setup(false)
assert.equal(traceTips(p,{...m,snap:false},grid),0)
assert.equal(traceTips({...p,editedMask:true},m,grid),0)
assert(traceTips(p,m,grid)>12)
assert.equal(owner[69*w+187],2)
setup(true)
assert(paleTips(p,m,grid)>8)
owner.fill(0)
assert.equal(paleTips(p,m,grid),0)
const paths=[[[0,0],[75,0],[330,410],[660,410],[930,0],[1000,0],[810,490],[810,1000],[190,1000],[190,490]]]
const field=crownField(paths)
assert(field(.06,.05)>.8)
assert.equal(field(.5,.74),0)
function dimensions(detailDepth,maskWidth=100){
 const skin={W:60,H:60,rgba:new Uint8Array(14400).fill(255)}
 const mesh=photoMesh('head',0,{shape:{paths,skin,sourceSize:[170,155]},form:'source',volume:{detailDepth,maskWidth}},137,144,145)
 const geo=mesh.geometry,pos=geo.attributes.position,tip=[],face=[],outline=[]
 for(let i=geo.userData.shellStart;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i)
  if(y>145)tip.push(pos.getZ(i))
  if(y<30)face.push(x)
  outline.push([x,y])
 }
 const range=a=>Math.max(...a)-Math.min(...a)
 return {tip:range(tip),width:range(face),outline}
}
const a=dimensions(0),b=dimensions(100)
assert.deepEqual(a.outline,b.outline)
assert(b.tip<a.tip*.45)
assert(dimensions(100,80).width<b.width*.85)
console.log('Head projection, thin geometry, custom width, pale and dark tips passed')
