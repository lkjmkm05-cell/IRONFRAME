// Area-weighted quadric error decimation. Edge candidates are sorted in
// batches. Two collapses in one batch cannot share an endpoint.
const next = i => i % 3 === 2 ? i - 2 : i + 1

// A crossing exactly on a grid corner can produce coincident endpoints.
// Join along zero-length edges only, never across nearby separate surfaces.
function clean(p, f) {
  const parent = new Uint32Array(p.length / 3)
  for (let i = 0; i < parent.length; ++i) parent[i] = i
  function root(a) {
    while (parent[a] !== a) a = parent[a]
    return a
  }
  for (let i = 0; i < f.length; ++i) {
    const a = f[i], b = f[next(i)]
    if (p[3*a] === p[3*b] && p[3*a+1] === p[3*b+1] && p[3*a+2] === p[3*b+2]) {
      parent[root(b)] = root(a)
    }
  }
  let end = 0
  for (let i = 0; i < f.length; i += 3) {
    const a = root(f[i]), b = root(f[i+1]), c = root(f[i+2])
    const x = p[3*b]-p[3*a], y = p[3*b+1]-p[3*a+1], z = p[3*b+2]-p[3*a+2]
    const u = p[3*c]-p[3*a], v = p[3*c+1]-p[3*a+1], w = p[3*c+2]-p[3*a+2]
    if (y*w === z*v && z*u === x*w && x*v === y*u) continue
    f[end++] = a; f[end++] = b; f[end++] = c
  }
  return f.subarray(0, end)
}

function incidence(faces, head, link) {
  head.fill(-1)
  for (let i = 0; i < faces.length; ++i) {
    link[i] = head[faces[i]]
    head[faces[i]] = i
  }
}

// Remove only isolated specks, keeping disconnected but long or detailed parts.
function removeSpecks(p, faces, head, link) {
  const visited = new Uint8Array(head.length), queue = new Uint32Array(head.length)
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < p.length; ++i) {
    low[i%3] = Math.min(low[i%3], p[i])
    high[i%3] = Math.max(high[i%3], p[i])
  }
  const limit = .03 * Math.max(...high.map((x, i) => x - low[i]))
  for (let start = 0; start < head.length; ++start) {
    if (visited[start] || head[start] < 0) continue
    queue[0] = start
    visited[start] = 1
    let count = 1
    low.fill(Infinity)
    high.fill(-Infinity)
    for (let i = 0; i < count; ++i) {
      const v = queue[i]
      for (let k = 0; k < 3; ++k) {
        low[k] = Math.min(low[k], p[3*v+k])
        high[k] = Math.max(high[k], p[3*v+k])
      }
      for (let c = head[v]; c >= 0; c = link[c]) {
        for (let j = next(c); j !== c; j = next(j)) {
          const w = faces[j]
          if (!visited[w]) {
            visited[w] = 1
            queue[count++] = w
          }
        }
      }
    }
    if (count < .0015 * head.length && high.every((x, i) => x - low[i] < limit)) {
      for (let i = 0; i < count; ++i) visited[queue[i]] = 2
    }
  }
  let end = 0
  for (const v of faces) if (visited[v] !== 2) faces[end++] = v
  return faces.subarray(0, end)
}

// Freeze both ends of boundary and non-manifold edges. Around each vertex,
// every outgoing edge must be unique and have exactly one incoming twin.
function protectEdges(f, head, link) {
  const fixed = new Uint8Array(head.length)
  const seen = new Int32Array(head.length).fill(-1)
  for (let a = 0; a < head.length; ++a) {
    for (let i = head[a]; i >= 0; i = link[i]) {
      const b = f[next(i)]
      if (seen[b] === a) fixed[a] = fixed[b] = 1
      seen[b] = a
    }
    for (let i = head[a]; i >= 0; i = link[i]) {
      const b = f[next(next(i))]
      if (seen[b] !== a) fixed[a] = fixed[b] = 1
      seen[b] = -1
    }
  }
  return fixed
}

function quadrics(p, f) {
  // Ten unique entries of the symmetric 4x4 plane outer product.
  const q = new Float64Array(p.length / 3 * 10)
  for (let i = 0; i < f.length; i += 3) {
    const a = 3*f[i], b = 3*f[i+1], c = 3*f[i+2]
    const u = p[b]-p[a], v = p[b+1]-p[a+1], w = p[b+2]-p[a+2]
    const h = p[c]-p[a], j = p[c+1]-p[a+1], k = p[c+2]-p[a+2]
    const x = v*k-w*j, y = w*h-u*k, z = u*j-v*h
    const area = Math.sqrt(x*x + y*y + z*z)
    if (!area) continue
    const d = -(x*p[a] + y*p[a+1] + z*p[a+2])
    for (let n = i; n < i+3; ++n) {
      const r = 10*f[n]
      q[r] += x*x/area; q[r+1] += x*y/area; q[r+2] += x*z/area
      q[r+3] += y*y/area; q[r+4] += y*z/area; q[r+5] += z*z/area
      q[r+6] += x*d/area; q[r+7] += y*d/area; q[r+8] += z*d/area
      q[r+9] += d*d/area
    }
  }
  return q
}

function candidate(p, q, a, b, point) {
  const i = 10*a, j = 10*b
  const xx = q[i]+q[j], xy = q[i+1]+q[j+1], xz = q[i+2]+q[j+2]
  const yy = q[i+3]+q[j+3], yz = q[i+4]+q[j+4], zz = q[i+5]+q[j+5]
  const bx = q[i+6]+q[j+6], by = q[i+7]+q[j+7], bz = q[i+8]+q[j+8]
  const u = p[3*b]-p[3*a], v = p[3*b+1]-p[3*a+1], w = p[3*b+2]-p[3*a+2]
  const mx = p[3*a]+u/2, my = p[3*a+1]+v/2, mz = p[3*a+2]+w/2
  const len2 = u*u+v*v+w*w

  // A weak midpoint constraint gives planar regions a stable solution and
  // favors short edges. Solve for the displacement from the midpoint.
  const r = (xx+yy+zz)*.0001
  const A = xx+r, B = yy+r, C = zz+r
  const l = -(xx*mx+xy*my+xz*mz+bx)
  const m = -(xy*mx+yy*my+yz*mz+by)
  const n = -(xz*mx+yz*my+zz*mz+bz)
  const aa = B*C-yz*yz, ab = xz*yz-xy*C, ac = xy*yz-xz*B
  const det = A*aa+xy*ab+xz*ac
  if (!(det > 0)) return Infinity
  let dx = (aa*l + ab*m + ac*n)/det
  let dy = (ab*l + (A*C-xz*xz)*m + (xy*xz-A*yz)*n)/det
  let dz = (ac*l + (xy*xz-A*yz)*m + (A*B-xy*xy)*n)/det
  // If planes intersect far away, minimize on the original edge instead.
  if (dx*dx+dy*dy+dz*dz > .36*len2) {
    const den = u*(A*u+xy*v+xz*w)+v*(xy*u+B*v+yz*w)+w*(xz*u+yz*v+C*w)
    const t = den ? Math.min(.5, Math.max(-.5, (l*u+m*v+n*w)/den)) : 0
    dx = t*u; dy = t*v; dz = t*w
  }
  const x = point[0] = mx+dx, y = point[1] = my+dy, z = point[2] = mz+dz
  const error = x*(xx*x+2*(xy*y+xz*z+bx)) + y*(yy*y+2*(yz*z+by)) +
    z*(zz*z+2*bz) + q[i+9]+q[j+9]
  return Math.max(0, error) + r*(dx*dx+dy*dy+dz*dz+.25*len2)
}

function safeFace(p, a, b, c, point) {
  a *= 3; b *= 3; c *= 3
  const u = p[c]-p[b], v = p[c+1]-p[b+1], w = p[c+2]-p[b+2]
  const h = p[a]-p[b], j = p[a+1]-p[b+1], k = p[a+2]-p[b+2]
  const x = v*k-w*j, y = w*h-u*k, z = u*j-v*h
  const s = point[0]-p[b], t = point[1]-p[b+1], r = point[2]-p[b+2]
  const X = v*r-w*t, Y = w*s-u*r, Z = u*t-v*s
  const dot = x*X+y*Y+z*Z, before = x*x+y*y+z*z, after = X*X+Y*Y+Z*Z
  // Reject folds over 60 degrees and nearly flattened triangles.
  return dot > 0 && dot*dot > .25*before*after && after > .001*before
}

function pack(p, f) {
  const ids = new Int32Array(p.length / 3).fill(-1)
  let count = 0
  for (let i = 0; i < f.length; ++i) {
    const a = f[i]
    if (ids[a] < 0) ids[a] = count++
    f[i] = ids[a]
  }
  const positions = new Float32Array(3*count)
  for (let i = 0; i < ids.length; ++i) {
    if (ids[i] < 0) continue
    for (let k = 0; k < 3; ++k) positions[3*ids[i]+k] = p[3*i+k]
  }
  return {positions, indices: f.slice()}
}

export function simplify({positions, indices}, target = 49500) {
  if (!Number.isInteger(target) || target < 4) throw new RangeError('Invalid triangle budget')
  if (!(positions instanceof Float32Array) || positions.length % 3 || !positions.every(Number.isFinite) ||
      !(indices instanceof Uint32Array) || indices.length % 3 || !indices.every(i => 3*i < positions.length)) {
    throw new TypeError('Invalid indexed triangle mesh')
  }
  const p = positions.slice(), count = p.length / 3
  let f = clean(p, indices.slice())
  const head = new Int32Array(count), link = new Int32Array(f.length)
  incidence(f, head, link)
  f = removeSpecks(p, f, head, link)
  if (f.length <= 3*target) return pack(p, f)
  incidence(f, head, link)
  const fixed = protectEdges(f, head, link), q = quadrics(p, f)
  const point = new Float32Array(3), seen = new Uint32Array(count)
  const used = new Uint8Array(count)
  const edges = new Uint32Array(f.length), costs = new Float64Array(f.length)
  let stamp = 0

  function canMerge(a, b) {
    // The two one-rings must share exactly the vertices opposite this
    // edge. The tetrahedron exception would create duplicate triangles.
    ++stamp
    let shared = 0, degree = 0
    for (let pass = 0; pass < 2; ++pass) {
      const v = pass ? b : a, other = pass ? a : b
      for (let i = head[v]; i >= 0; i = link[i]) {
        const x = f[next(i)], y = f[next(next(i))]
        if (x === y) continue
        ++degree
        if (!pass) seen[x] = stamp
        else if (seen[x] === stamp) ++shared
        if (x !== other && y !== other && !safeFace(p, v, x, y, point)) return false
      }
    }
    return shared === 2 && degree > 6
  }

  while (f.length > 3*target) {
    let n = 0
    for (let i = 0; i < f.length; ++i) {
      const a = f[i], b = f[next(i)]
      if (a >= b || fixed[a] || fixed[b]) continue
      costs[i] = candidate(p, q, a, b, point)
      edges[n++] = i
    }
    const order = edges.subarray(0, n).sort((a, b) => costs[a] - costs[b])
    // Reprice the neighborhood before attempting expensive edges. If all
    // cheap candidates are illegal, continue looking until one succeeds.
    const limit = Math.max(64, Math.min(n*.3, f.length/3 - target))
    let removed = 0
    used.fill(0)
    for (let j = 0; j < n && (j < limit || !removed); ++j) {
      const i = order[j], a = f[i], b = f[next(i)]
      if (used[a] || used[b] || !Number.isFinite(costs[i])) continue
      candidate(p, q, a, b, point)
      if (!canMerge(a, b)) continue
      used[a] = used[b] = 1
      for (let k = head[b]; k >= 0; k = link[k]) f[k] = a
      p.set(point, 3*a)
      for (let k = 0; k < 10; ++k) q[10*a+k] += q[10*b+k]
      removed += 6
      if (f.length - removed <= 3*target) break
    }
    if (!removed) break
    let end = 0
    for (let i = 0; i < f.length; i += 3) {
      const a = f[i], b = f[i+1], c = f[i+2]
      if (a === b || b === c || c === a) continue
      f[end++] = a; f[end++] = b; f[end++] = c
    }
    f = f.subarray(0, end)
    incidence(f, head, link)
  }
  return pack(p, f)
}
