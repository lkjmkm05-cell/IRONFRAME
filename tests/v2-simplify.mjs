import assert from 'node:assert/strict'
import {surfaceNets} from '../dist/v2/reconstruction/surface-nets.js'
import {simplify} from '../dist/v2/reconstruction/simplify.js'

function shape(distance) {
  const size = 41, field = new Float32Array(size**3)
  const c = i => Math.abs(2*i/(size-1)-1)
  let i = 0
  for (let z = 0; z < size; ++z) for (let y = 0; y < size; ++y) {
    for (let x = 0; x < size; ++x) field[i++] = .76 - distance(c(x), c(y), c(z))
  }
  return surfaceNets(field, {size, extent:1})
}

function checkSolid({positions:p, indices:f}, budget) {
  assert(p instanceof Float32Array && p.every(Number.isFinite))
  assert(f instanceof Uint32Array && f.every(i => i*3 < p.length))
  assert(f.length <= 3*budget && f.length >= 3*(budget-1))
  const edges = new Map()
  for (let i = 0; i < f.length; i += 3) {
    const a = f[i]*3, b = f[i+1]*3, c = f[i+2]*3
    const x = p[b]-p[a], y = p[b+1]-p[a+1], z = p[b+2]-p[a+2]
    const u = p[c]-p[a], v = p[c+1]-p[a+1], w = p[c+2]-p[a+2]
    assert((y*w-z*v)*p[a]+(z*u-x*w)*p[a+1]+(x*v-y*u)*p[a+2] > 0, 'outward winding')
    for (let j = 0; j < 3; ++j) {
      const from = f[i+j], to = f[i+(j+1)%3]
      const key = Math.min(from,to)*p.length + Math.max(from,to)
      const sign = from < to ? 1 : -1
      if (edges.has(key)) {
        assert.equal(edges.get(key), -sign, 'each edge has one opposite twin')
        edges.set(key, 0)
      } else edges.set(key, sign)
    }
  }
  assert([...edges.values()].every(n => n === 0))
  assert.equal(p.length/3 - edges.size + f.length/3, 2)
}

const sphere = shape(Math.hypot)
const copy = {positions:sphere.positions.slice(), indices:sphere.indices.slice()}
const reduced = simplify(sphere, 1001)
assert.deepEqual(sphere, copy)
assert.deepEqual(simplify(sphere, 1001), reduced)
checkSolid(reduced, 1001)
for (let i = 0; i < reduced.positions.length; i += 3) {
  assert(Math.abs(Math.hypot(...reduced.positions.subarray(i, i+3)) - .76) < .005)
}

// Sharp features should survive even a large reduction of flat faces.
const cube = simplify(shape(Math.max), 150)
checkSolid(cube, 150)
for (const x of [-.76,.76]) for (const y of [-.76,.76]) for (const z of [-.76,.76]) {
  let nearest = Infinity
  const p = cube.positions
  for (let i = 0; i < p.length; i += 3) {
    nearest = Math.min(nearest, Math.hypot(x-p[i],y-p[i+1],z-p[i+2]))
  }
  assert(nearest < .02, 'all eight corners retained')
}

function detached(width) {
  const positions = Float32Array.of(...sphere.positions, 1,0,0, 1+width,0,0, 1,width,0, 1,0,width)
  const extra = [0,2,1, 0,1,3, 1,2,3, 2,0,3].map(i => i+sphere.positions.length/3)
  return simplify({positions, indices:Uint32Array.of(...sphere.indices,...extra)})
}
assert.equal(detached(.003).indices.length, sphere.indices.length)
assert.equal(detached(.1).indices.length, sphere.indices.length + 12)

// No internal edge can be collapsed without moving a boundary vertex.
const strip = {
  positions:Float32Array.of(0,0,0, 0,1,0, 1,0,0, 1,1,0, 2,0,0, 2,1,0, 3,0,0, 3,1,0),
  indices:Uint32Array.of(0,2,1, 2,3,1, 2,4,3, 4,5,3, 4,6,5, 6,7,5)
}
assert.equal(simplify(strip, 4).indices.length, strip.indices.length)

// Exact zero-area triangles and unused vertices are cleaned under budget.
const fan = {
  positions:Float32Array.of(0,0,0, 1,0,0, 1,1,0, 0,1,0, 1,1,0, 1,2,0),
  indices:Uint32Array.of(0,1,2, 0,4,3, 0,2,4, 1,2,5)
}
const fixed = simplify(fan)
assert.equal(fixed.positions.length, 12)
assert.equal(fixed.indices.length, 6)
assert.notEqual(fixed.positions.buffer, fan.positions.buffer)
assert.notEqual(fixed.indices.buffer, fan.indices.buffer)
assert.throws(() => simplify(fan, -1), RangeError)
assert.throws(() => simplify({...fan, indices:Uint32Array.of(1,2,6)}), TypeError)
assert.throws(() => simplify({...fan, positions:fan.positions.slice().fill(NaN)}), TypeError)
