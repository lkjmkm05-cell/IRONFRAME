import assert from 'node:assert/strict'
import {chooseViews,registerPaint,projectCamera} from '../dist/photo-blend.js'
import {forge} from '../dist/forge.js'
import {raster} from '../dist/solid-view.js'
import {singlePart} from '../dist/parts.js'
import {Vector3,ShaderLib,Float32BufferAttribute} from '../dist/t.js'

const cams=[0,1,2,3,4,5,6,7].map(i=>({i}))
const pair={}
for(let i=0;i<8;i++){
 chooseViews(cams,i*Math.PI/4,pair)
 assert.equal(pair.a.i,i)
 assert.equal(pair.mix,0)
 chooseViews(cams,(i+.5)*Math.PI/4,pair)
 assert.equal(pair.a.i,i)
 assert.equal(pair.b.i,(i+1)%8)
 assert(Math.abs(pair.mix-.5)<1e-6)
}
chooseViews([cams[0],cams[4]],Math.PI/2,pair)
assert(!pair.a&&!pair.mix,'missing profile uses base atlas')
chooseViews([cams[0],cams[2]],Math.PI/4,pair)
assert.equal(pair.a.i,0)
assert.equal(pair.b.i,2)
assert(Math.abs(pair.mix-.5)<1e-6)

// A narrow side crop at the top must not simply inherit full-width UVs.
const pos=new Float32BufferAttribute([-1,1,0,1,1,0,1,-1,0,-1,1,0,1,-1,0,-1,-1,0],3)
const uv=new Float32BufferAttribute(new Float32Array(12),2)
const skin={rows:Array.from({length:25},(_,i)=>[.2*(1-i/24),1-.2*(1-i/24)])}
const cam={i:2,c:1,s:0,l:-1,r:1,top:1,bottom:-1,flip:false,u:0,v:0,du:1,dv:1}
registerPaint(pos,0,skin,cam)
projectCamera(uv,pos,0,cam)
assert(Math.abs(uv.getX(0)-.2)<.001)
assert(Math.abs(uv.getX(1)-.8)<.001)
assert.equal(uv.getX(2),1)

function part(color,i){
 const w=64,h=100,mask=new Uint8Array(w*h).fill(1),data=new Uint8ClampedArray(4*w*h)
 for(let j=0;j<mask.length;j++)data.set([...color,255],4*j)
 return singlePart({w,h,mask,raw:{data},bounds:[0,0,w,h]},'lower',-1,i)[0].shape
}
const cfg={photoOnly:true,fit:{multi:true},'lower-1':{shape:part([235,20,20],0),views:{1:part([20,235,20],1),2:part([20,20,235],2)}}}
const unit=forge(cfg),mesh=unit.pieces['lower-1']
assert(mesh.viewBlend&&mesh.viewFallback)
const shader={uniforms:{},vertexShader:ShaderLib.basic.vertexShader,fragmentShader:ShaderLib.basic.fragmentShader}
mesh.material.onBeforeCompile(shader)
assert(shader.vertexShader.includes('baseView=fallbackUv'))
assert(shader.fragmentShader.includes('texture2D(map,otherView)'))
assert(shader.fragmentShader.includes('texture2D(map,baseView)'))
assert.equal(shader.uniforms.viewMix,mesh.viewBlend)
mesh.geometry.computeBoundingBox()
mesh.position.copy(mesh.geometry.boundingBox.getCenter(new Vector3()).multiply(mesh.scale)).negate()
unit.root.position.y=565
const render=raster(unit.root,120),x=4*(60*120+60)
function sample(angle){
 unit.root.rotation.y=angle
 const b=render(230)
 assert(b[x+3])
 return [...b.slice(x,x+3)]
}
const a=sample(0),b=sample(Math.PI/8),c=sample(Math.PI/4)
assert(a[0]>a[1]*4&&c[1]>c[0]*4)
assert(Math.abs(b[0]-b[1])<4&&b[0]>70)
for(let i=0;i<72;i++){
 const q=sample(i*Math.PI/36)
 assert(q.every(Number.isFinite))
 assert(mesh.geometry.attributes.uv.array.every(Number.isFinite))
 assert(mesh.viewBlend.value>=0&&mesh.viewBlend.value<=1)
}
unit.root.rotation.set(Math.PI/2,0,0)
render(230)
assert.equal(mesh.viewFallback.value,1)
unit.dispose()
