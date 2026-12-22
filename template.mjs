import assert from 'node:assert/strict'
import {portraitParts} from '../dist/template.js'
import {renderPortrait} from '../dist/portrait-ui.js'
import {forge} from '../dist/forge.js'
const width=120,height=140,data=new Uint8ClampedArray(width*height*4)
function fill(x,y,w,h,color){
 for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)data.set([...color,255],4*(j*width+i))
}
fill(0,0,width,height,[217,222,230])
fill(20,58,80,66,[37,70,186])
fill(28,88,64,14,[248,199,47])
const basic=portraitParts({width,height,data})
assert.equal(basic[0].shape.skin.template.prongs,2)
assert.equal(basic[1].shape.skin.template.slats,3)
fill(35,14,50,4,[247,192,32])
fill(51,84,18,36,[195,22,40])
const pair=portraitParts({width,height,data})
assert.equal(pair[0].shape.skin.template.prongs,4)
assert.equal(pair[1].shape.skin.template.split,true)
for(const angle of [0,.8,Math.PI/2,Math.PI]){
 const a=renderPortrait(pair,angle,128)
 assert(a.filter((n,i)=>i%4===3&&n>0).length>2000)
 assert.notDeepEqual(a,renderPortrait(basic,angle,128))
}
const cfg=Object.fromEntries(pair.map(part=>[part.name,part]))
const rig=forge(structuredClone(cfg))
for(const name of ['head','chest']){
 const {position,uv}=rig.pieces[name].geometry.attributes
 assert(position.array.every(Number.isFinite))
 assert(uv.array.every(n=>n>=0&&n<=1))
}
rig.dispose()
console.log('Portrait fittings, mesh integrity, rotation and structured clone passed')
