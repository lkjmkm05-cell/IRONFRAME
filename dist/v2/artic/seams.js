// The packed mesh is non-indexed, with positions, normals and UVs in blocks.
// Measure sRGB code-value differences in [0,255], independent of lighting.
function atlas({packed, width, height, data}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) ||
      width < 1 || height < 1 || data.length !== 4*width*height ||
      packed.length % 24) throw new Error('Invalid triangle atlas')
  const uv = packed.subarray(packed.length / 8 * 6)
  function sample(a, b, t, out) {
    const x = Math.max(0, Math.min(width-1, width*((1-t)*uv[2*a]+t*uv[2*b])-.5))
    const y = Math.max(0, Math.min(height-1, height*((1-t)*uv[2*a+1]+t*uv[2*b+1])-.5))
    const u = Math.floor(x), v = Math.floor(y), dx = x-u, dy = y-v
    const i = 4*(v*width+u), j = i + (u < width-1 ? 4 : 0)
    const row = v < height-1 ? 4*width : 0
    for (let c = 0; c < 3; c++) {
      out[c] = (1-dy)*((1-dx)*data[i+c] + dx*data[j+c]) +
        dy*((1-dx)*data[i+row+c] + dx*data[j+row+c])
    }
  }
  const left = [], right = []
  function jump(a, b, c, d) {
    let sum = 0
    for (let t = .25; t < 1; t += .25) {
      sample(a, b, t, left)
      sample(c, d, t, right)
      for (let k = 0; k < 3; k++) sum += Math.abs(left[k]-right[k])
    }
    return sum / 9
  }
  return {uv, jump}
}

// Each two-face edge with a UV split in the original atlas gets one vote,
// including transitions to the unobserved swatch. Newly packed tile borders
// never change the sample set. No splits means no measurement.
export function edgeStats(before, after) {
  const source = atlas(before), result = atlas(after)
  const p = before.packed, count = p.length/8
  if (p.length !== after.packed.length) throw new Error('Mesh size changed')
  for (let i = 0; i < 3*count; i++) {
    if (p[i] !== after.packed[i]) throw new Error('Mesh positions or order changed')
  }
  const vertices = new Map(), ids = new Uint32Array(count), pairs = new Map()
  for (let i = 0; i < count; i++) {
    const key = p[3*i]+','+p[3*i+1]+','+p[3*i+2]
    if (!vertices.has(key)) vertices.set(key, vertices.size)
    ids[i] = vertices.get(key)
  }
  for (let i = 0; i < count; i++) {
    const j = i%3 === 2 ? i-2 : i+1
    if (ids[i] === ids[j]) continue
    const [a,b] = ids[i] < ids[j] ? [i,j] : [j,i]
    const key = ids[a]*count+ids[b]
    const pair = pairs.get(key)
    if (pair) pair.push(a, b)
    else pairs.set(key, [a,b])
  }
  const {uv} = source
  const same = (i,j) => uv[2*i] === uv[2*j] && uv[2*i+1] === uv[2*j+1]
  let edges = 0, oldSum = 0, newSum = 0
  for (const pair of pairs.values()) {
    if (pair.length !== 4) continue
    const [a,b,c,d] = pair
    if (same(a,c) && same(b,d)) continue
    oldSum += source.jump(a,b,c,d)
    newSum += result.jump(a,b,c,d)
    edges++
  }
  return {edges, before: edges ? oldSum/edges : null, after: edges ? newSum/edges : null}
}
