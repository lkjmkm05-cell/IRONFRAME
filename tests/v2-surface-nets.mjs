import assert from 'node:assert/strict'
import {surfaceNets} from '../dist/v2/reconstruction/surface-nets.js'

function sample(size, extent, fn) {
  const field = new Float32Array(size ** 3)
  const coord = i => (2 * i / (size - 1) - 1) * extent
  for (let z = 0; z < size; ++z) for (let y = 0; y < size; ++y) {
    for (let x = 0; x < size; ++x) {
      field[x + size * (y + size * z)] = fn(coord(x), coord(y), coord(z))
    }
  }
  return surfaceNets(field, {size, extent})
}

function checkFaces({positions, indices}, checkNormal) {
  assert(positions instanceof Float32Array && positions.length % 3 === 0)
  assert(indices instanceof Uint32Array && indices.length % 3 === 0)
  assert(positions.every(Number.isFinite))
  assert(indices.every(v => 3 * v < positions.length))
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3
    const origin = positions.slice(a, a + 3)
    const [x, y, z] = origin.map((v, j) => positions[b + j] - v)
    const [u, v, w] = origin.map((v, j) => positions[c + j] - v)
    checkNormal([y * w - z * v, z * u - x * w, x * v - y * u], origin)
  }
}

const radius = 1.27
const sphere = sample(29, 2, (x, y, z) => radius - Math.hypot(x, y, z))
assert(sphere.indices.length > 0)
checkFaces(sphere, ([nx, ny, nz], [x, y, z]) => {
  assert(nx * x + ny * y + nz * z > 0, 'all faces point outward')
  assert(Math.abs(Math.hypot(x, y, z) - radius) < 0.01)
})
const edges = new Map()
for (let i = 0; i < sphere.indices.length; i += 3) {
  for (let j = 0; j < 3; ++j) {
    const a = sphere.indices[i + j], b = sphere.indices[i + (j + 1) % 3]
    const key = a < b ? a + ',' + b : b + ',' + a
    const uses = edges.get(key) ?? []
    uses.push(a < b ? 1 : -1)
    edges.set(key, uses)
  }
}
for (const uses of edges.values()) assert.deepEqual(uses.sort(), [-1, 1])
assert.equal(sphere.positions.length / 3 - edges.size + sphere.indices.length / 3, 2)

// Open planes at the boundary must not wrap indices or add a fictitious cap.
for (const axis of [0, 1, 2]) for (const sign of [-1, 1]) {
  const coordinate = sign === 1 ? 0.375 : 0
  const plane = sample(7, 3, (...p) => sign * (coordinate - p[axis]))
  assert.equal(plane.positions.length / 3, 6 * 6)
  assert.equal(plane.indices.length / 3, 5 * 5 * 2)
  for (let i = axis; i < plane.positions.length; i += 3) {
    assert.equal(plane.positions[i], coordinate)
  }
  checkFaces(plane, normal => assert(normal[axis] * sign > 0))
}
for (const value of [-1, 0, 1]) {
  const empty = sample(4, 1, () => value)
  assert.equal(empty.positions.length, 0)
  assert.equal(empty.indices.length, 0)
}
assert.throws(() => sample(1, 1, () => 1), RangeError)
assert.throws(() => sample(2, 0, () => 1), RangeError)
assert.throws(() => sample(3, 1, () => NaN), RangeError)
assert.throws(() => surfaceNets(new Float32Array(7), {size: 2, extent: 1}), TypeError)
console.log('Surface Nets sphere, winding, boundary and input checks passed')
