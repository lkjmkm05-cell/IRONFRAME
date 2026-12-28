import assert from 'node:assert/strict'
import {edgeStats} from '../dist/v2/artic/seams.js'

function panel(uv) {
  // Edge 0->1 is traversed in reverse by the neighbouring face (3->4).
  const packed = new Float32Array(48)
  packed.set([0,0,0, 1,0,0, 0,1,0, 1,0,0, 0,0,0, 1,-1,0])
  packed.set(uv, 36)
  const data = new Uint8ClampedArray([
    0,0,0,255, 120,0,0,255,
    0,0,0,255, 120,0,0,255
  ])
  return {packed, width:2, height:2, data}
}

const gap = panel([.25,.25, .25,.25, .25,.25, .75,.75, .25,.75, .25,.75])
const matched = panel([.25,.25, .75,.25, .25,.25, .75,.75, .25,.75, .25,.75])
const continuous = panel([.25,.25, .75,.25, .25,.25, .75,.25, .25,.25, .25,.75])
assert.deepEqual(edgeStats(gap, matched), {edges:1, before:20, after:0})
assert.deepEqual(edgeStats(matched, gap), {edges:1, before:0, after:20})
assert.deepEqual(edgeStats(continuous, gap), {edges:0, before:null, after:null})
// An adjacent previously unknown flat swatch counts too. The three samples
// interpolate the bottom row at .25, .5 and .75 across the edge.
gap.data[0] = 60
assert.equal(edgeStats(gap, continuous).before, 60/9)
gap.packed[0] = -1
assert.throws(() => edgeStats(gap, matched), /positions/)
assert.throws(() => edgeStats({...gap, width:3}, matched), /atlas/)
