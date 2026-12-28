import assert from 'node:assert/strict'
import {repaint} from '../dist/v2/artic/repaint.js'

// Two triangles facing the camera. The second shares an edge but only its
// first two vertices are observed. Transparent pixels have hostile RGB.
const packed = new Float32Array(48)
packed.set([-.5,-.5,0, .5,-.5,0, -.5,.5,0, -.5,.5,0, .5,-.5,0, .5,.5,0])
for (let i=20; i<36; i+=3) packed[i] = 1
const data = new Uint8ClampedArray(4*8*8)
const swatch = [103,106,111,255], foreground = [72,148,199,255]
for (let j=0; j<data.length; j+=4) data.set([255,0,255,0],j)
data.set(swatch)
for (const [x,y] of [[2,6],[6,6],[2,2]]) data.set(foreground,4*(8*y+x))
const input = {packed, data, width:8, height:8}
const original = structuredClone(input)
const views = [{eye:[0,0,4], matrix:[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]}]
const result = repaint(input,views,8)
assert.deepEqual(input,original)
assert.notEqual(result.packed,packed)
assert.deepEqual(result.packed.slice(0,36),packed.slice(0,36))
assert(result.packed.subarray(36).every(v => v>0 && v<1))
assert.deepEqual(result.stats,{vertices:4,inferred:1,unresolved:0})
assert.equal(result.width,16)
assert.equal(result.height,16)
function checkTiles(out,expected) {
  for (let i=0; i<4*out.width*8; i+=4) {
    assert.deepEqual(Array.from(out.data.subarray(i,i+4)),expected)
  }
}
checkTiles(result,foreground)
assert.deepEqual(repaint(input,views,8),result)

// With no observed vertices, the designated neutral swatch is used, never
// the RGB of an alpha-zero photo pixel or a different viewpoint's image.
const hidden = original.data.slice()
for (let j=7;j<hidden.length;j+=4) hidden[j] = 0
const unseen = repaint({...input,data:hidden},views,8)
assert.deepEqual(unseen.stats,{vertices:4,inferred:4,unresolved:4})
checkTiles(unseen,swatch)
assert.throws(() => repaint(input,[]))
assert.throws(() => repaint(input,views,3))
assert.throws(() => repaint({...input,packed:packed.subarray(1)},views))
assert.throws(() => repaint({...input,data:data.subarray(4)},views))
