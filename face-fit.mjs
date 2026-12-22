import assert from 'node:assert/strict'
import {fittedFace} from '../dist/face-fit.js'
import {photoMesh} from '../dist/photo-mesh.js'
const skin={W:48,H:48,rows:Array.from({length:48},()=>[0,1]),rgba:new Uint8Array(48*48*4)}
for(let i=0;i<48*48;i++)skin.rgba.set([210,211,220,255],4*i)
const opt={shape:{skin,paths:[[[0,0],[1000,0],[1000,1000],[0,1000]]]}}
assert(!fittedFace(opt))
for(let i=19;i<=25;i++)skin.rgba.set([192,30,47,255],4*(48*35+i))
assert(fittedFace(opt).template)
assert(!fittedFace({...opt,form:'free'}))
const orig=skin.rgba.slice()
function make(form,volume){
 const mesh=photoMesh('head',0,{...opt,form,volume},137,144,145)
 const {position,uv}=mesh.geometry.attributes
 assert(position.array.every(Number.isFinite))
 assert(uv.array.every(n=>n>=0&&n<=1))
 mesh.geometry.computeBoundingBox()
 return {box:mesh.geometry.boundingBox,n:position.count,xyz:position.array}
}
assert(make('angular',{antenna:132}).box.max.x>make('angular',{antenna:65}).box.max.x)
assert(make('round',{pipes:true}).n>make('round',{pipes:false}).n)
const a=make('round',{lensOffset:40,lensSize:110}),b=make('round',{lensOffset:-40,lensSize:110})
assert(a.xyz.some((x,i)=>Math.abs(x-b.xyz[i])>40))
assert.deepEqual(skin.rgba,orig)
assert.deepEqual([...fittedFace(opt,{eyeColor:'#f10eab'}).rgba.slice(16,19)],[241,14,171])
