// Corner numbers encode the x, y and z offsets in bits 0, 1 and 2.
// Precompute the crossing edges for each of the 256 sign configurations.
const crossings = Array.from({length: 256}, (_, mask) => {
  const edges = []
  for (let axis = 1; axis <= 4; axis *= 2) {
    for (let a = 0; a < 8; ++a) {
      if (a & axis) continue
      const b = a | axis
      if (((mask >> a) ^ (mask >> b)) & 1) edges.push([a, b, axis])
    }
  }
  return edges
})

// Samples are x-fastest on [-extent, extent]^3. Only positive values are
// inside. A surface crossing the grid boundary stays open at the clipping edge.
export function surfaceNets(field, {size, extent}) {
  if (!Number.isInteger(size) || size < 2 || !Number.isFinite(extent) || extent <= 0) {
    throw new RangeError('Invalid Surface Nets grid')
  }
  if (!(field instanceof Float32Array) || field.length !== size ** 3) {
    throw new TypeError('Expected size³ Float32 samples')
  }
  for (let i = 0; i < field.length; ++i) {
    if (!Number.isFinite(field[i])) throw new RangeError('Non-finite field sample')
  }

  const positions = [], indices = []
  const step = 2 * extent / (size - 1)
  const plane = size * size, row = size - 1, layer = row * row
  // For each crossing we only need this cell and neighbors in the current
  // and previous layers. Homogeneous cells never participate in a quad.
  const cells = new Uint32Array(2 * layer)
  const values = new Float32Array(8)

  function quad(at, u, v, inside) {
    const a = cells[at], b = cells[at + u], c = cells[at + u + v], d = cells[at + v]
    if (inside) indices.push(a, b, c, a, c, d)
    else indices.push(a, d, c, a, c, b)
  }

  for (let z = 0; z < row; ++z) {
    const offset = (z & 1) * layer, back = offset ? -layer : layer
    for (let y = 0; y < row; ++y) {
      let i = z * plane + y * size, at = offset + y * row
      for (let x = 0; x < row; ++x, ++i, ++at) {
        const j = i + plane
        const mask = (field[i] > 0) | (field[i + 1] > 0) << 1 |
          (field[i + size] > 0) << 2 | (field[i + size + 1] > 0) << 3 |
          (field[j] > 0) << 4 | (field[j + 1] > 0) << 5 |
          (field[j + size] > 0) << 6 | (field[j + size + 1] > 0) << 7
        if (mask === 0 || mask === 255) continue

        values[0] = field[i]
        values[1] = field[i + 1]
        values[2] = field[i + size]
        values[3] = field[i + size + 1]
        values[4] = field[j]
        values[5] = field[j + 1]
        values[6] = field[j + size]
        values[7] = field[j + size + 1]
        // Place the dual vertex at the mean of linearly interpolated crossings.
        const edges = crossings[mask]
        let sx = 0, sy = 0, sz = 0
        for (let e = 0; e < edges.length; ++e) {
          const [a, b, axis] = edges[e]
          const t = values[a] / (values[a] - values[b])
          sx += axis === 1 ? t : a & 1
          sy += axis === 2 ? t : (a >> 1) & 1
          sz += axis === 4 ? t : a >> 2
        }
        cells[at] = positions.length / 3
        positions.push(
          (x + sx / edges.length) * step - extent,
          (y + sy / edges.length) * step - extent,
          (z + sz / edges.length) * step - extent
        )

        // Emit each quad exactly once at its lowest sample. Cyclic axis
        // order gives a positive normal on an inside-to-outside crossing.
        const inside = values[0] > 0
        if (y && z && inside !== (values[1] > 0)) quad(at, -row, back, inside)
        if (z && x && inside !== (values[2] > 0)) quad(at, back, -1, inside)
        if (x && y && inside !== (values[4] > 0)) quad(at, -1, -row, inside)
      }
    }
  }
  return {positions: new Float32Array(positions), indices: new Uint32Array(indices)}
}
