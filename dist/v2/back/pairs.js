// 두 장씩: 촬영 안내의 각도에서 조금씩 흔든 출발점으로 여러 번 풀어 가장 많이 맞는 위치를 고른다.
import {fund, samp, mul, tr, solve, rng, move as step} from './math.js'
function refine(A, B, B0, m, sig, it, lam) {
  for (let t = 0; t < it; t++) {
    const F = fund(A, B),
      Fs = [0, 1, 2, 3, 4, 5].map(k => {
        const d = [0, 0, 0, 0, 0, 0]
        d[k] = 1e-5
        return fund(A, step(B, d))
      }),
      H = new Float64Array(36),
      g = new Float64Array(6)
    for (const x of m) {
      const q = [x[2], x[3]],
        e = samp(F, x, q),
        w = 1 / (1 + (e / sig) ** 2) ** 2
      if (w < 1e-3) continue
      const J = Fs.map(G => (samp(G, x, q) - e) / 1e-5)
      for (let a = 0; a < 6; a++) {
        g[a] -= w * J[a] * e
        for (let b = 0; b < 6; b++) H[6 * a + b] += w * J[a] * J[b]
      }
    }
    const D = mul(B.R, tr(B0.R)),
      r = [(D[7] - D[5]) / 2, (D[2] - D[6]) / 2, (D[3] - D[1]) / 2]
    for (let k = 0; k < 3; k++) {
      const u = lam * (5 / 0.17) ** 2,
        v = lam * (5 / 0.25) ** 2
      H[7 * k] += u
      g[k] -= u * r[k]
      H[7 * (3 + k)] += v
      g[3 + k] -= v * (B.c[k] - B0.c[k])
    }
    const d = solve(H, g, 6)
    if (!d.every(Number.isFinite) || Math.hypot(d[0], d[1], d[2]) > 1) return null
    B = step(B, [...d])
  }
  return B
}
const score = (A, B, m, t = 3) => {
  const F = fund(A, B)
  let s = 0
  for (const x of m) {
    const e = samp(F, x, [x[2], x[3]])
    if (Math.abs(e) < t) s += x[7] * (1 - (e / t) ** 2)
  }
  return s
}
export function pairPose(A, B0, m, seed, tries = 260) {
  const R = rng(seed),
    top = [],
    n = m.length,
    G = () => R() + R() + R() + R() - 2
  m = m.slice().sort((a, b) => a[4] - b[4])
  for (let h = 0; h < tries; h++) {
    const lim = Math.min(n, 20 + Math.floor((n * h) / tries)),
      s = []
    while (s.length < 7) s.push(m[Math.floor(R() * lim)])
    let B = step(B0, [G() * 0.12, G() * 0.12, G() * 0.08, G() * 0.15, G() * 0.15, G() * 0.15])
    B = refine(A, B, B0, s, 200, 4, 0.3)
    if (B) B = refine(A, B, B0, s, 30, 3, 0.1)
    if (!B) continue
    top.push([score(A, B, m, 8), B])
  }
  top.sort((a, b) => b[0] - a[0])
  let best = [-1, B0]
  for (const [, B1] of top.slice(0, 12)) {
    let B = refine(A, B1, B0, m, 8, 8, 0.05)
    if (B) B = refine(A, B, B0, m, 2.5, 8, 0.02)
    if (!B) continue
    const s = score(A, B, m)
    if (s > best[0]) best = [s, B]
  }
  return best
}
export function weigh(m) {
  return m.filter(x => x[4] < 0.88).map(x => [...x.slice(0, 7), Math.min(1, (0.95 - x[4]) / 0.25)])
}
// 짝을 섞은 가짜 자료로도 풀어 우연히 맞는 수준을 함께 잰다.
export function meet({A, B, m, seed}) {
  const [s, best] = pairPose(A, B, m, seed),
    sh = rng(seed + 9),
    q = m.map(x => [...x]),
    o = q.map(x => [x[2], x[3]])
  for (let k = o.length - 1; k > 0; k--) {
    const j = Math.floor(sh() * (k + 1))
    ;[o[k], o[j]] = [o[j], o[k]]
  }
  q.forEach((x, k) => {
    x[2] = o[k][0]
    x[3] = o[k][1]
  })
  return {s, B: best, z: pairPose(A, B, q, seed + 1, 120)[0]}
}
