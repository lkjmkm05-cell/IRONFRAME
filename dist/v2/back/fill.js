// 기준 사진에서 믿는 깊이를 뼈대로 두고, 색이 이어지는 쪽으로만 번지게 해 빈 곳을 채운다.
import {W, N, world, proj} from './depth.js'
function fill(L, ref, I, smooth = 0.25) {
  const c = L.cams[ref],
    own = L.dep(ref),
    ok = L.ok(ref),
    pts = Array.from({length: N}, () => null)
  for (const i of L.use) {
    const D = L.dep(i),
      O = L.ok(i),
      z = L.cams[i].R[6] * c.R[6] + L.cams[i].R[7] * c.R[7] + L.cams[i].R[8] * c.R[8]
    if (z < 0.75) continue
    for (let y = 3, q; y < W - 3; y++)
      for (let x = 3; x < W - 3; x++) {
        q = y * W + x
        if (O[q] < (i === ref ? 2 : 3)) continue
        const [u, v, d] = proj(c, world(L.cams[i], x, y, D[q])),
          U = Math.round(u),
          V = Math.round(v)
        if (U < 0 || V < 0 || U >= W || V >= W) continue
        ;(pts[V * W + U] ??= []).push(d)
      }
  }
  const val = new Float32Array(N),
    wt = new Float32Array(N)
  for (let q = 0; q < N; q++) {
    let p = pts[q]
    if (!p) continue
    p.sort((a, b) => a - b)
    const f = ok[q] >= 2 ? own[q] : p[0]
    p = p.filter(d => Math.abs(d - f) < 0.005)
    if (p.length < 2) continue
    val[q] = p[p.length >> 1]
    wt[q] = Math.min(1, p.length / 5)
  }
  // 둘레와 동떨어진 점은 버린다.
  for (let y = 4; y < W - 4; y++)
    for (let x = 4; x < W - 4; x++) {
      const q = y * W + x
      if (!wt[q]) continue
      let n = 0,
        a = 0
      for (let j = -4; j <= 4; j++)
        for (let i = -4; i <= 4; i++) {
          const o = q + j * W + i
          if (wt[o]) {
            a++
            if (Math.abs(val[o] - val[q]) < 0.006) n++
          }
        }
      if (n < 12 || n < 0.45 * a) wt[q] = 0
    }
  const wx = new Float32Array(N),
    wy = new Float32Array(N),
    G = (p, q) => {
      let s = 0
      for (let k = 0; k < 3; k++) s = Math.max(s, Math.abs(I[3 * p + k] - I[3 * q + k]))
      return Math.exp(-s / 5) + 0.004
    }
  for (let q = 0; q < N - W; q++) {
    wx[q] = G(q, q + 1)
    wy[q] = G(q, q + W)
  }
  let s = 0,
    n = 0
  for (let q = 0; q < N; q++)
    if (wt[q]) {
      s += val[q]
      n++
    }
  const d = new Float32Array(N).fill(s / n),
    rob = Float32Array.from(wt)
  // 거친 칸부터 채워 멀리까지 이어지게 한다.
  for (let st = 32; st >= 1; st >>= 1) {
    for (let it = 0; it < (st > 1 ? 60 : 400); it++)
      for (let y = 0; y < W; y++)
        for (let x = (y + it) & 1; x < W; x += 1) {
          const q = y * W + x
          let a = ((rob[q] * 0.6) / smooth) * (st > 1 ? 0.3 : 1),
            b = a * val[q]
          if (x > 0) {
            const w = wx[q - 1]
            a += w
            b += w * d[q - 1]
          }
          if (x < W - 1) {
            const w = wx[q]
            a += w
            b += w * d[q + 1]
          }
          if (y > 0) {
            const w = wy[q - W]
            a += w
            b += w * d[q - W]
          }
          if (y < W - 1) {
            const w = wy[q]
            a += w
            b += w * d[q + W]
          }
          d[q] += (st > 1 ? 1.0 : 1.8) * (b / a - d[q])
        }
    for (let q = 0; q < N; q++) rob[q] = wt[q] / (1 + ((d[q] - val[q]) / 0.006) ** 2)
  }
  return {d, wt, val}
}
// 잰 화소까지의 거리
function gap(wt) {
  const D = new Float32Array(N).fill(99)
  for (let q = 0; q < N; q++) if (wt[q]) D[q] = 0
  const r2 = Math.SQRT2
  for (let y = 1; y < W; y++)
    for (let x = 1; x < W - 1; x++) {
      const q = y * W + x
      D[q] = Math.min(D[q], D[q - 1] + 1, D[q - W] + 1, D[q - W - 1] + r2, D[q - W + 1] + r2)
    }
  for (let y = W - 2; y >= 0; y--)
    for (let x = W - 2; x > 0; x--) {
      const q = y * W + x
      D[q] = Math.min(D[q], D[q + 1] + 1, D[q + W] + 1, D[q + W + 1] + r2, D[q + W - 1] + r2)
    }
  return D
}
// deps와 oks는 사진마다의 깊이와 맞는 사진 수, picture는 기준 사진의 색이다.
export function complete({cams, deps, oks, ref, picture}) {
  const {d, wt} = fill({cams, use: cams.map((_, i) => i), dep: i => deps[i], ok: i => oks[i]}, ref, picture)
  return {d, D: gap(wt)}
}
