// Incidence lists keep the filter on the connected surface. Two nearby
// sheets (for example opposite sides of a thin plate) must not be blended.
function incidence(count, indices) {
  const start = new Uint32Array(count + 1)
  for (const v of indices) {
    if (v >= count) throw new RangeError('Vertex index out of range')
    ++start[v + 1]
  }
  for (let i = 1; i <= count; ++i) start[i] += start[i - 1]
  const cursor = start.slice(), corners = new Uint32Array(indices.length)
  for (let i = 0; i < indices.length; ++i) corners[cursor[indices[i]]++] = i
  return {start, corners}
}

function normals(p, triangles, area) {
  const n = new Float32Array(triangles.length)
  for (let f = 0; f < triangles.length; f += 3) {
    const i = 3 * triangles[f], j = 3 * triangles[f + 1], k = 3 * triangles[f + 2]
    const u = p[j] - p[i], v = p[j+1] - p[i+1], w = p[j+2] - p[i+2]
    const a = p[k] - p[i], b = p[k+1] - p[i+1], c = p[k+2] - p[i+2]
    const x = v*c - w*b, y = w*a - u*c, z = u*b - v*a
    const length = Math.sqrt(x*x + y*y + z*z)
    area[f / 3] = length
    if (!length) continue
    n[f] = x / length
    n[f+1] = y / length
    n[f+2] = z / length
  }
  return n
}

// Shared edges contribute twice, shared vertices once. The angular kernel
// vanishes at 45 degrees, so a clean crease remains two separate planes.
function bilateral(n, area, triangles, {start, corners}, {support, p, centers} = {}) {
  const out = new Float32Array(n.length)
  for (let f = 0; f < n.length; f += 3) {
    if (!area[f / 3]) continue
    let x = 0, y = 0, z = 0, mass = 0, consistent = 0
    let u = 0, v = 0, w = 0, total = 0
    for (let i = f; i < f + 3; ++i) {
      const vertex = triangles[i]
      for (let j = start[vertex]; j < start[vertex+1]; ++j) {
        const g = corners[j] - corners[j] % 3
        const dot = n[f]*n[g] + n[f+1]*n[g+1] + n[f+2]*n[g+2]
        mass += area[g / 3]
        if (dot <= Math.SQRT1_2) continue
        const k = (dot - Math.SQRT1_2) / (1 - Math.SQRT1_2)
        consistent += area[g / 3] * k * k
        const weight = area[g / 3] * k * k * (g === f ? 1 / 3 : 1)
        x += weight * n[g]
        y += weight * n[g+1]
        z += weight * n[g+2]
        if (centers) {
          const a = 3 * triangles[g], b = 3 * triangles[g+1], c = 3 * triangles[g+2]
          u += weight * (p[a] + p[b] + p[c])
          v += weight * (p[a+1] + p[b+1] + p[c+1])
          w += weight * (p[a+2] + p[b+2] + p[c+2])
          total += weight
        }
      }
    }
    const scale = 1 / Math.sqrt(x*x + y*y + z*z)
    out[f] = x * scale
    out[f+1] = y * scale
    out[f+2] = z * scale
    // Favour planes backed by coherent faces over transitional bevels.
    if (support) support[f / 3] = area[f / 3] * (consistent / mass) ** 4
    if (centers) {
      centers[f] = u / (3 * total)
      centers[f+1] = v / (3 * total)
      centers[f+2] = w / (3 * total)
    }
  }
  return out
}

// Fit each vertex to its incident planes through the filtered centroids.
// Distinct normals on either side of a bevel can meet at a ridge.
function fit(p, {start, corners}, n, centers, area, step) {
  const next = p.slice()
  for (let v = 0; v + 1 < start.length; ++v) {
    const i = 3 * v
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0
    let rx = 0, ry = 0, rz = 0, weight = 0
    for (let j = start[v]; j < start[v+1]; ++j) {
      const c = corners[j], f = c - c % 3
      const x = n[f], y = n[f+1], z = n[f+2], w = area[f / 3]
      const d = x*(centers[f] - p[i]) + y*(centers[f+1] - p[i+1]) + z*(centers[f+2] - p[i+2])
      weight += w
      xx += w*x*x; xy += w*x*y; xz += w*x*z
      yy += w*y*y; yz += w*y*z; zz += w*z*z
      rx += w*x*d; ry += w*y*d; rz += w*z*d
    }
    if (!weight) continue
    // Small diagonal regularizer anchors unconstrained directions along
    // flat faces and straight edges. Solve the symmetric 3x3 normal system.
    const lambda = .05 * weight
    xx += lambda; yy += lambda; zz += lambda
    const a = yy*zz - yz*yz, b = xz*yz - xy*zz, c = xy*yz - xz*yy
    const d = xx*zz - xz*xz, e = xy*xz - xx*yz, f = xx*yy - xy*xy
    const inv = 1 / (xx*a + xy*b + xz*c)
    const dx = (a*rx + b*ry + c*rz) * inv
    const dy = (b*rx + d*ry + e*rz) * inv
    const dz = (c*rx + e*ry + f*rz) * inv
    const scale = Math.min(.8, .35 * step / Math.sqrt(dx*dx + dy*dy + dz*dz))
    next[i] += dx * scale
    next[i+1] += dy * scale
    next[i+2] += dz * scale
  }
  return next
}

// If a move would invert or collapse a triangle, retract its vertices.
// Recheck adjacent faces until every nondegenerate face retains orientation.
function guard(p, next, t, normal, area, {start, corners}) {
  const queue = []
  function check(f) {
    const a = 3 * t[f], b = 3 * t[f+1], c = 3 * t[f+2]
    const x = next[b] - next[a], y = next[b+1] - next[a+1], z = next[b+2] - next[a+2]
    const u = next[c] - next[a], v = next[c+1] - next[a+1], w = next[c+2] - next[a+2]
    const projected = normal[f]*(y*w - z*v) + normal[f+1]*(z*u - x*w) + normal[f+2]*(x*v - y*u)
    if (projected >= .2 * area[f / 3]) return
    for (let j = f; j < f + 3; ++j) {
      const vertex = t[j], i = 3 * vertex
      if (next[i] === p[i] && next[i+1] === p[i+1] && next[i+2] === p[i+2]) continue
      next[i] = p[i]; next[i+1] = p[i+1]; next[i+2] = p[i+2]
      for (let k = start[vertex]; k < start[vertex+1]; ++k) {
        queue.push(corners[k] - corners[k] % 3)
      }
    }
  }
  for (let f = 0; f < t.length; f += 3) check(f)
  while (queue.length) check(queue.pop())
}

export function sharpen({positions, indices}, step) {
  if (!(step > 0) || !Number.isFinite(step)) throw new RangeError('Invalid grid spacing')
  if (!(positions instanceof Float32Array) || !(indices instanceof Uint32Array) ||
      positions.length % 3 || indices.length % 3 || !positions.every(Number.isFinite)) {
    throw new TypeError('Expected finite positions and indexed triangles')
  }
  const links = incidence(positions.length / 3, indices)
  const area = new Float64Array(indices.length / 3)
  const raw = normals(positions, indices, area)
  const support = new Float64Array(area.length)
  const centers = new Float64Array(indices.length)
  const first = bilateral(raw, area, indices, links, {support})
  const second = bilateral(first, support, indices, links)
  const filtered = bilateral(second, support, indices, links, {p: positions, centers})
  const next = fit(positions, links, filtered, centers, area, step)
  guard(positions, next, indices, raw, area, links)
  return {positions: next, indices: indices.slice()}
}
