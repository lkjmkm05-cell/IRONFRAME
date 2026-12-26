import assert from 'node:assert/strict'
import {sharpen} from '../dist/v2/reconstruction/sharpen.js'
import {surfaceNets} from '../dist/v2/reconstruction/surface-nets.js'

function mesh(p, t) {
  return {positions: new Float32Array(p), indices: new Uint32Array(t)}
}

// The two panels share an edge. Already sharp, flat geometry must stay put.
const crease = mesh([
  0,0,0, 1,0,0, 0,1,0, 1,1,0, 0,0,1, 1,0,1
], [0,1,2, 1,3,2, 1,0,4, 4,5,1])
assert.deepEqual(sharpen(crease, 1), crease)

// Alternating sub-voxel noise on a flat sheet.
const p = [], t = []
for (let y = 0; y < 12; ++y) {
  for (let x = 0; x < 12; ++x) {
    const i = x + y * 12
    p.push(x, y, .06 * Math.sin(1.7*x + 4.2*y) + .07 * Math.cos(3*y))
    if (x && y) t.push(i-13, i-12, i, i-13, i, i-1)
  }
}
const flat = sharpen(mesh(p, t), 1)
function rmsZ(points) {
  let error = 0
  for (let i = 2; i < points.length; i += 3) error += points[i] ** 2
  return Math.sqrt(error / (points.length / 3))
}
assert(rmsZ(flat.positions) < .5 * rmsZ(p))

// A known box sampled off grid: assess the physical distance to the
// nearest ideal edge independently of normal smoothing at render time.
const size = 21, step = .1, radius = .55
const field = Float32Array.from({length: size ** 3}, (_, i) => {
  const x = i % size, y = Math.floor(i / size) % size, z = Math.floor(i / (size * size))
  return radius - Math.max(Math.abs(x*step - 1), Math.abs(y*step - 1), Math.abs(z*step - 1))
})
const box = surfaceNets(field, {size, extent: 1})
const original = structuredClone(box)
const result = sharpen(box, step)
assert.deepEqual(box, original)
assert.notEqual(result.positions, box.positions)
assert.notEqual(result.indices, box.indices)
assert.deepEqual(result.indices, box.indices)
let before = 0, after = 0, edges = 0
for (let i = 0; i < box.positions.length; i += 3) {
  const a = box.positions.slice(i, i + 3), b = result.positions.slice(i, i + 3)
  assert(Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]) <= .35 * step + 1e-6)
  const outside = [...a.keys()].filter(k => Math.abs(a[k]) > .5)
  if (outside.length !== 2) continue
  const distance = point => Math.hypot(...outside.map(k => radius - Math.abs(point[k])))
  before += distance(a)
  after += distance(b)
  ++edges
}
assert(edges > 0 && after < .8 * before)

// Check orientation and projected area after applying all displacements.
function normal({positions: v, indices: t}, f) {
  const a = 3*t[f], b = 3*t[f+1], c = 3*t[f+2]
  const x = v[b]-v[a], y = v[b+1]-v[a+1], z = v[b+2]-v[a+2]
  const X = v[c]-v[a], Y = v[c+1]-v[a+1], Z = v[c+2]-v[a+2]
  return [y*Z - z*Y, z*X - x*Z, x*Y - y*X]
}
const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2]
for (let f = 0; f < box.indices.length; f += 3) {
  const a = normal(box, f), b = normal(result, f)
  assert(dot(a, b) >= .199 * dot(a, a))
}
const degenerate = mesh([0,0,0, 1,0,0, 2,0,0], [0,1,2])
assert.deepEqual(sharpen(degenerate, 1), degenerate)
assert.throws(() => sharpen(crease, 0), /spacing/)
assert.throws(() => sharpen(mesh([0,0,0], [0,0,1]), 1), /out of range/)
assert.throws(() => sharpen(mesh([NaN,0,0], []), 1), /finite/)
