import assert from 'node:assert/strict'
import {headPaint} from '../dist/swept-head.js'
import {photoMesh} from '../dist/photo-mesh.js'
const s={W:60,H:100,rgba:new Uint8Array(60*100*4),rows:Array.from({length:100},()=>[0,1])}
for(let j=0;j<100;j++)for(let i=0;i<60;i++){
 const color=j>=63&&j<76?[255,45,143]:j>=42&&j<61?[28,194,40]:[36,51,205]
 s.rgba.set([...color,255],(j*60+i)*4)
}
const auto=headPaint(s).rgba
assert(auto[5]>200&&auto[4]<60)
assert.deepEqual([...auto.slice(16,19)],[255,45,143])
const custom=headPaint(s,{browColor:'#e7be1c',eyeColor:'#bcfa59',portColor:'#305013'},'#676767').rgba
assert.deepEqual([...custom.slice(4,7)],[231,190,28])
assert.deepEqual([...custom.slice(12,19)],[48,80,19,255,188,250,89])
function bounds(volume){
 const mesh=photoMesh('head',0,{shape:{curved:true,skin:s},volume},137,144,145)
 mesh.geometry.computeBoundingBox()
 return mesh.geometry.boundingBox
}
const a=bounds({}),b=bounds({finLength:128,maskWidth:84})
assert(b.min.z<a.min.z&&b.max.x<a.max.x)
console.log('Different brow, eye and sensor pigments, width and crest passed')
