import assert from 'node:assert/strict'
import {carve} from '../dist/v2/reconstruction/visual-hull.js'

const matrix = new Float64Array([
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1
])
const front = {
  matrix, confidence: 1, width: 4, height: 4,
  mask: Uint8Array.of(
    1, 1, 0, 0,
    1, 1, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0
  )
}
const side = {...front, matrix: new Float64Array([
  0, 0, -1, 0,
  0, 1, 0, 0,
  1, 0, 0, 0,
  0, 0, 0, 1
])}
const grid = {size: 9, extent: 1}
const idx = (x, y, z) => x + 9 * (y + 9 * z)
const a = carve([front], grid)
assert(a instanceof Float32Array)
assert.equal(a.length, 9 ** 3)
assert.equal(a[idx(3, 5, 4)], 0.5)
assert.equal(a[idx(4, 5, 4)], 0)
assert.equal(a[idx(5, 5, 4)], -0.5)
assert.equal(a[idx(3, 4, 4)], 0)
assert.equal(a[idx(5, 3, 4)], Math.fround(0.5 - Math.SQRT2))
assert.equal(a[idx(0, 5, 4)], 0)

// Equal reliability means exact intersection across the whole volume.
const b = carve([side], grid)
const progress = []
const both = carve([front, side], {...grid, progress: n => progress.push(n)})
assert.deepEqual(progress, [0, 0.5, 1])
for (let i = 0; i < both.length; ++i) assert.equal(both[i], Math.min(a[i], b[i]))
assert.deepEqual(carve([side, front].map(v => ({...v, confidence: 0.6})), grid), both)
assert.equal(both[idx(3, 5, 5)], -0.5)
const uncertain = carve([front, {...side, confidence: 0.4}], grid)
assert(uncertain[idx(3, 5, 5)] > 0)
assert(uncertain[idx(3, 5, 7)] < 0)
assert(uncertain[idx(5, 5, 3)] < 0)

// Rectangular raster, z-dependent homogeneous w, and a subpixel sample.
const perspective = matrix.slice()
perspective[11] = -1
perspective[10] = 0.1
const stripe = carve([{
  width: 4, height: 2, mask: Uint8Array.of(0, 1, 0, 0, 0, 0, 0, 0),
  matrix: perspective
}], grid)
assert.equal(stripe[idx(3, 6, 4)], 0.5)
assert.equal(stripe[idx(3, 8, 0)], 0.25)
assert(Math.abs(stripe[idx(3, 6, 0)] - (2 - Math.SQRT2) / 16) < 1e-7)
assert(stripe[idx(3, 6, 7)] < 0)
assert(stripe[idx(3, 6, 8)] < 0)

assert.throws(() => carve([], grid), /views/)
assert.throws(() => carve([front], {...grid, size: 1}), /grid/)
for (const change of [
  {mask: new Uint8Array(3)}, {mask: new Uint8Array(16)},
  {mask: new Uint8Array(16).fill(1)}, {mask: new Uint8Array(16).fill(255)},
  {matrix: new Float64Array(16)}, {matrix: matrix.slice().fill(NaN)},
  {confidence: 0}, {confidence: NaN}
]) {
  assert.throws(() => carve([front, {...front, ...change}], grid), /View 1/)
}
