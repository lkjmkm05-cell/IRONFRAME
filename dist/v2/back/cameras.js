// 확실한 두 장에서 점의 입체 위치를 구하고, 나머지 사진을 한 장씩 그 점들에 맞춰 붙인다.
import {mul, tr, app, solve, F0, CX, CY, ba, proj, ray, rng, move as step} from './math.js'
const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len = a => Math.hypot(a[0], a[1], a[2]),
  H = 6,
  S = 2 * H + 1,
  M = S * S
function pyr({g, w, h}) {
  const L = []
  for (let l = 0; l < 5; l++) {
    const b = new Float32Array(w * h)
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const q = y * w + x
        b[q] = (4 * g[q] + 2 * (g[q - 1] + g[q + 1] + g[q - w] + g[q + w]) + g[q - w - 1] + g[q - w + 1] + g[q + w - 1] + g[q + w + 1]) / 16
      }
    L.push({g: b, w, h})
    const W = w >> 1,
      H = h >> 1,
      n = new Float32Array(W * H)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const q = 2 * y * w + 2 * x
        n[y * W + x] = (b[q] + b[q + 1] + b[q + w] + b[q + w + 1]) / 4
      }
    g = n
    w = W
    h = H
  }
  return L
}
const samp = (I, x, y) => {
  if (!(x >= 1 && y >= 1 && x < I.w - 2 && y < I.h - 2)) return NaN
  const X = x | 0,
    Y = y | 0,
    a = x - X,
    b = y - Y,
    q = Y * I.w + X
  return (I.g[q] * (1 - a) + I.g[q + 1] * a) * (1 - b) + (I.g[q + I.w] * (1 - a) + I.g[q + I.w + 1] * a) * b
}
const MD = 49,
  norm = (p, M = S * S) => {
    let s = 0,
      z = 0
    for (let i = 0; i < M; i++) s += p[i]
    s /= M
    for (let i = 0; i < M; i++) {
      p[i] -= s
      z += p[i] * p[i]
    }
    z = Math.sqrt(z + M * 2)
    for (let i = 0; i < M; i++) p[i] /= z
    return p
  }
// 세계 좌표의 면 방향 후보. 이 좌표는 안내의 정면을 기준으로 한다.
const NS = [
  [0, 0, 1],
  [0, 0.6, 0.8],
  [0, -0.5, 0.87],
  [-0.64, 0, 0.77],
  [0.64, 0, 0.77],
  [-0.5, 0.5, 0.7],
  [0.5, 0.5, 0.7]
]
// 기준 사진의 작은 조각이 놓인 면이 다른 사진에서 어떻게 보이는지
function warp(A, B, X, n) {
  const Q = (C, Y) => {
      const p = proj(C, Y)
      return [p[0], p[1]]
    },
    l = Math.hypot(n[0], n[2]),
    u = [n[2] / l, 0, -n[0] / l],
    v = cross(n, u),
    e = 0.002,
    a0 = Q(A, X),
    b0 = Q(B, X),
    au = sub2(Q(A, add(X, u, e)), a0),
    av = sub2(Q(A, add(X, v, e)), a0),
    bu = sub2(Q(B, add(X, u, e)), b0),
    bv = sub2(Q(B, add(X, v, e)), b0),
    D = bu[0] * bv[1] - bv[0] * bu[1]
  /* B의 변화 → A의 변화 */ const i = [bv[1] / D, -bv[0] / D, -bu[1] / D, bu[0] / D]
  return {b0, a0, m: [au[0] * i[0] + av[0] * i[2], au[0] * i[1] + av[0] * i[3], au[1] * i[0] + av[1] * i[2], au[1] * i[1] + av[1] * i[3]]}
}
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]],
  add = (a, u, e) => [a[0] + u[0] * e, a[1] + u[1] * e, a[2] + u[2] * e]
export function run(MA, pr, look, {ids = [...Array(15).keys()], seed = 1, log = () => {}, start = 0, pics, only = false, extra = [], lone = 0} = {}) {
  const I = pics,
    plan = [...Array(15)].map((_, i) => ({...look(i), f: F0})),
    C = Array.from({length: 15})
  // 짝에 한 번이라도 쓰인 점을 모은다.
  const pts = [],
    grid = new Map(),
    get = (c, x, y, s) => {
      const X = (x / 3) | 0,
        Y = (y / 3) | 0
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const v = grid.get(c * 1e6 + (Y + j) * 1000 + X + i)
          if (v !== undefined && Math.hypot(pts[v].x - x, pts[v].y - y) < 2.2) return v
        }
      grid.set(c * 1e6 + Y * 1000 + X, pts.length)
      pts.push({c, x, y, s, r: 1, l: Math.max(0, Math.min(4, Math.round(Math.log2(s / 1.8)))), X: null, n: 0, o: []})
      return pts.length - 1
    }
  const E = MA.map((e, i) => ({...e, q: pr[i].s / (pr[i].z + 1), s: pr[i].s, B: pr[i].B}))
    .filter(e => ids.includes(e.a) && ids.includes(e.b))
    .map(e => ({...e, k: e.m.filter(x => x[4] < 0.84).map(x => [get(e.a, x[0], x[1], x[5]), get(e.b, x[2], x[3], x[6]), x[4]])}))
  for (const e of E)
    for (const k of e.k) {
      pts[k[0]].r = Math.min(pts[k[0]].r, k[2])
      pts[k[1]].r = Math.min(pts[k[1]].r, k[2])
    }
  const byq = pts.slice().sort((a, b) => a.r - b.r)
  // 짝을 못 찾은 점도 카메라를 알고 나면 깊이를 훑어 확인할 수 있다. 마지막 다듬기에만 쓴다.
  const paired = pts.length
  extra.forEach((l, c) => {
    for (const p of l) get(c, p.x, p.y, p.s)
  })
  const more = pts.splice(paired).sort((a, b) => b.s - a.s)
  const init = E.filter(e => Math.abs((e.a % 5) - (e.b % 5)) + Math.abs(((e.a / 5) | 0) - ((e.b / 5) | 0)) === 1).sort((a, b) => b.s - a.s)[start]
  C[init.a] = plan[init.a]
  C[init.b] = init.B
  log('출발', init.a + 1, init.b + 1)
  const order = [init.a, init.b]
  let lo = 0.7,
    hi = 1.8,
    mid = [0, 0, 0]
  const near = (a, c) => {
    const u = sub(C[a].c, mid),
      v = sub(C[c].c, mid)
    return dot(u, v) / len(u) / len(v)
  }
  // 점마다 시선을 따라 깊이를 훑어 이웃 사진과 가장 닮은 자리를 찾는다.
  function depth(p) {
    const A = C[p.c],
      nb = order
        .filter(c => c !== p.c && near(p.c, c) > 0.72 && near(p.c, c) < 0.997)
        .sort((a, b) => near(p.c, b) - near(p.c, a))
        .slice(0, 3)
    if (!nb.length) return
    const r = ray(A, p.x, p.y),
      zl = 2 ** p.l,
      best = []
    for (let ni = 0; ni < NS.length; ni++) {
      const n = NS[ni]
      if (-dot(n, r) / len(r) < 0.3) continue
      const ref = new Float32Array(MD),
        X0 = add(A.c, r, (lo + hi) / 2) /* A 조각은 그대로, B를 편다 */
      {
        let i = 0,
          bad = 0
        for (let y = -H; y <= H; y += 2)
          for (let x = -H; x <= H; x += 2) bad |= Number.isNaN((ref[i++] = samp(I[p.c][p.l], p.x / zl - 0.5 + x, p.y / zl - 0.5 + y)))
        if (bad) return
        norm(ref, MD)
      }
      const w = Math.max(
          ...nb.map(c => {
            const a = proj(C[c], add(A.c, r, lo)),
              b = proj(C[c], add(A.c, r, hi))
            return Math.hypot(a[0] - b[0], a[1] - b[1])
          })
        ),
        K = Math.min(200, Math.max(20, Math.ceil(w / zl / 1.6))),
        W = nb.map(c => ({c, w: warp(C[c], A, X0, n)}))
      for (let k = 0; k < K; k++) {
        const z = 1 / (1 / lo + ((1 / hi - 1 / lo) * k) / (K - 1)),
          X = add(A.c, r, z)
        let s = 0,
          m = 0
        for (const {c, w} of W) {
          const b = proj(C[c], X),
            T = I[c][p.l]
          let v = 0,
            sa = 0,
            sq = 0
          let i = 0,
            bad = 0
          for (let y = -H; y <= H; y += 2)
            for (let x = -H; x <= H; x += 2) {
              const t = samp(T, b[0] / zl - 0.5 + w.m[0] * x + w.m[1] * y, b[1] / zl - 0.5 + w.m[2] * x + w.m[3] * y)
              v += t * ref[i++]
              sa += t
              sq += t * t
            }
          if (Number.isNaN(v)) continue
          s += v / Math.sqrt(Math.max(0, sq - (sa * sa) / MD) + MD * 2)
          m++
        }
        if (m) best.push([s / m, z, ni])
      }
    }
    if (!best.length) return
    best.sort((a, b) => b[0] - a[0])
    const top = best[0]
    if (top[0] < 0.78) return
    const sec = best.find(b => Math.abs(b[1] - top[1]) > 0.025)
    if (sec && sec[0] > top[0] - 0.06) return
    p.X = add(A.c, r, top[1])
    p.n = top[2]
  }
  function find(p, c, B, rad) {
    const A = C[p.c],
      n = NS[p.n],
      zl = 2 ** p.l,
      T = I[p.c][p.l],
      d = sub(B.c, p.X),
      L = len(d)
    if (dot(d, n) / L < 0.3 || dot(sub(A.c, p.X), d) / L / len(sub(A.c, p.X)) < 0.6) return null
    const {b0, m} = warp(A, B, p.X, n),
      J = I[c][p.l],
      ref = new Float32Array(M)
    let i = 0,
      bad = 0
    for (let y = -H; y <= H; y++)
      for (let x = -H; x <= H; x++)
        bad |= Number.isNaN((ref[i++] = samp(T, p.x / zl - 0.5 + m[0] * x + m[1] * y, p.y / zl - 0.5 + m[2] * x + m[3] * y)))
    if (bad) return null
    norm(ref)
    const bx = Math.round(b0[0] / zl - 0.5),
      by = Math.round(b0[1] / zl - 0.5),
      R = Math.max(2, Math.min(8, Math.ceil(rad / zl)))
    if (bx - R - H < 1 || by - R - H < 1 || bx + R + H >= J.w - 1 || by + R + H >= J.h - 1) return null
    const D = 2 * R + 1,
      sc = new Float32Array(D * D)
    let t = 0
    for (let j = -R; j <= R; j++)
      for (let k = -R; k <= R; k++) {
        let v = 0,
          sa = 0,
          sq = 0,
          i = 0
        for (let y = -H; y <= H; y++) {
          let q = (by + j + y) * J.w + bx + k - H
          for (let x = 0; x < S; x++) {
            const e = J.g[q++]
            v += e * ref[i++]
            sa += e
            sq += e * e
          }
        }
        sc[t++] = v / Math.sqrt(Math.max(0, sq - (sa * sa) / M) + M * 2)
      }
    let at = 0
    for (let q = 1; q < D * D; q++) if (sc[q] > sc[at]) at = q
    const v = sc[at],
      k = at % D,
      j = (at / D) | 0
    if (v < 0.8 || k < 1 || j < 1 || k > D - 2 || j > D - 2) return null
    let two = 0
    for (let q = 0; q < D * D; q++) if (Math.abs((q % D) - k) > 2 || Math.abs(((q / D) | 0) - j) > 2) two = Math.max(two, sc[q])
    if (two > v - 0.04) return null
    const fx = (sc[at + 1] - sc[at - 1]) / (2 * (2 * v - sc[at + 1] - sc[at - 1]) || 1),
      fy = (sc[at + D] - sc[at - D]) / (2 * (2 * v - sc[at + D] - sc[at - D]) || 1)
    return [(bx - R + k + fx + 0.5) * zl, (by - R + j + fy + 0.5) * zl, zl]
  }
  // 후보 자리에서 이미 아는 점들이 실제로 보이는지 확인한다.
  function probe(c, B0, P) {
    let B = B0,
      n = 0,
      N = 0
    for (const rad of [40, 16, 6]) {
      const l = []
      N = 0
      for (const p of P) {
        const q = proj(B, p.X)
        if (q[2] < 0.2 || q[0] < 0 || q[1] < 0 || q[0] > 2 * CX || q[1] > 2 * CY) continue
        N++
        const f = find(p, c, B, rad)
        if (f) l.push([p.X, f[0], f[1], 1 / f[2], f[2]])
      }
      if (l.length < 6) return [0, B0, N]
      const Q = fit(B, B0, l, rad === 40 ? 25 : 8, 8, 0.003)
      if (!Q) return [0, B0, N]
      const G = rad === 40 ? fit(Q, B0, l, 8, 6, 0.001) : Q
      if (!G) return [0, B0, N]
      B = G
      n = l.filter(([X, x, y, , z]) => {
        const q = proj(B, X)
        return Math.hypot(q[0] - x, q[1] - y) < 2.5 * z
      }).length
      if (n < 5) return [n, B, N]
    }
    return [n, B, N]
  }
  // 모든 점을 붙은 사진마다 다시 찾는다.
  function track(rad, need) {
    const X = [],
      obs = [],
      own = []
    for (const p of pts) {
      if (!p.X || !C[p.c]) continue
      p.o = []
      const A = C[p.c],
        n = NS[p.n],
        zl = 2 ** p.l,
        T = I[p.c][p.l]
      for (const c of order) {
        if (c === p.c) continue
        const f = find(p, c, C[c], rad)
        if (f) p.o.push([c, ...f])
      }
      if (p.o.length < need) continue
      const id = X.length
      X.push(p.X)
      own.push(p)
      obs.push([p.c, id, p.x, p.y, 1, 1.5 * zl])
      for (const o of p.o) obs.push([o[0], id, o[1], o[2], 1, 1.5 * o[3]])
    }
    return {X, obs, own}
  }
  function settle(rads, tight = 1.7) {
    let info
    for (const [rad, need] of rads) {
      const T = track(rad, need)
      if (T.X.length < 8) return null
      const o = ba(
        C.map(c => c ?? plan[0]),
        T.X,
        T.obs,
        {it: 15, prior: C.map(c => c ?? plan[0]), wp: 1}
      )
      for (const c of order) C[c] = o.C[c]
      const good = new Map()
      T.obs.forEach(([c, p, x, y, , z]) => {
        const q = proj(C[c], o.X[p])
        if (q[2] > 0 && Math.hypot(q[0] - x, q[1] - y) < tight * z) good.set(p, (good.get(p) ?? 0) + 1)
      })
      let n2 = 0,
        n3 = 0
      const per = new Array(15).fill(0)
      T.own.forEach((p, i) => {
        const g = good.get(i) ?? 0
        if (g >= 2) {
          p.X = o.X[i]
          n2++
          if (g >= 3) n3++
        } else p.X = null
      })
      T.obs.forEach(([c, p, x, y, , z]) => {
        if ((good.get(p) ?? 0) < 3) return
        const q = proj(C[c], o.X[p])
        if (Math.hypot(q[0] - x, q[1] - y) < tight * z) per[c]++
      })
      info = {
        n2,
        n3,
        per,
        X: o.X,
        obs: T.obs,
        e: T.obs.map(([c, p, x, y]) => {
          const q = proj(C[c], o.X[p])
          return Math.hypot(q[0] - x, q[1] - y)
        })
      }
    }
    const Z = []
    for (const p of pts) if (p.X && C[p.c]) Z.push(proj(C[p.c], p.X)[2])
    Z.sort((a, b) => a - b)
    if (Z.length > 20) {
      lo = Math.max(0.4, Z[(Z.length * 0.05) | 0] * 0.85)
      hi = Z[(Z.length * 0.95) | 0] * 1.2
      const g = pts.filter(p => p.X)
      mid = [0, 1, 2].map(k => {
        const s = g.map(p => p.X[k]).sort((a, b) => a - b)
        return s[s.length >> 1]
      })
    }
    return info
  }
  const fit = (B, B0, l, sig, it, lam) => {
    for (let t = 0; t < it; t++) {
      const A = new Float64Array(36),
        g = new Float64Array(6)
      for (const [X, x, y, w0] of l) {
        const v = app(B.R, sub(X, B.c))
        if (v[2] < 0.1) continue
        const iz = 1 / v[2],
          f = B.f,
          ex = CX + f * v[0] * iz - x,
          ey = CY + f * v[1] * iz - y,
          w = w0 / (1 + (ex * ex + ey * ey) / sig / sig) ** 2,
          Q = B.R,
          J = d => [
            v[1] * d[2] - v[2] * d[1],
            v[2] * d[0] - v[0] * d[2],
            v[0] * d[1] - v[1] * d[0],
            ...[0, 1, 2].map(k => -(d[0] * Q[k] + d[1] * Q[3 + k] + d[2] * Q[6 + k]))
          ],
          u = J([f * iz, 0, -f * v[0] * iz * iz]),
          s = J([0, f * iz, -f * v[1] * iz * iz])
        for (let a = 0; a < 6; a++) {
          g[a] -= w * (u[a] * ex + s[a] * ey)
          for (let b = 0; b < 6; b++) A[6 * a + b] += w * (u[a] * u[b] + s[a] * s[b])
        }
      }
      for (let k = 0; k < 3; k++) {
        A[7 * k] += lam * 900
        A[7 * (3 + k)] += lam * 400
        g[3 + k] -= lam * 400 * (B.c[k] - B0.c[k])
      }
      const d = solve(A, g, 6)
      if (!d.every(Number.isFinite) || Math.hypot(d[0], d[1], d[2]) > 1.2) return null
      B = step(B, [...d])
    }
    return B
  }
  // 2차원과 3차원의 짝으로 새 사진의 자리를 찾는다.
  function pnp(B0, L, sd, tries) {
    const R = rng(sd),
      G = () => R() + R() + R() + R() - 2,
      sc = (B, t) => {
        let s = 0
        for (const [X, x, y, w] of L) {
          const q = proj(B, X)
          if (q[2] < 0.2) continue
          const e = ((q[0] - x) ** 2 + (q[1] - y) ** 2) / t / t
          if (e < 1) s += w * (1 - e)
        }
        return s
      }
    let best = [0, null]
    const top = [],
      tops = []
    for (let h = 0; h < tries; h++) {
      const l = []
      while (l.length < 4) l.push(L[(R() * L.length) | 0])
      let B = step(B0, [G() * 0.1, G() * 0.1, G() * 0.06, G() * 0.15, G() * 0.15, G() * 0.15])
      B = fit(B, B0, l, 400, 6, 0.3)
      if (B) B = fit(B, B0, l, 60, 4, 0.02)
      if (B) top.push([sc(B, 16), B])
    }
    top.sort((a, b) => b[0] - a[0])
    for (const [, B] of top.slice(0, 40)) {
      let Q = fit(B, B0, L, 12, 8, 0.01)
      if (Q) Q = fit(Q, B0, L, 5, 8, 0.001)
      if (Q) {
        const s = sc(Q, 10)
        if (s > best[0]) best = [s, Q]
        if (!tops.some(z => len(sub(z[1].c, Q.c)) < 0.05)) tops.push([s, Q])
      }
    }
    tops.sort((a, b) => b[0] - a[0])
    return [...best, tops]
  }
  const pairsOf = c => {
    const L = []
    for (const e of E) {
      const sw = e.a === c ? 0 : e.b === c ? 1 : -1
      if (sw < 0) continue
      const o = sw ? e.a : e.b
      if (!C[o]) continue
      for (const k of e.k) {
        const P = pts[k[sw ? 0 : 1]],
          Q = pts[k[sw ? 1 : 0]]
        if (P.X) L.push([P.X, Q.x, Q.y, Math.min(1, (0.97 - k[2]) / 0.25)])
      }
    }
    return L
  }
  const fill = nw => {
    const k = new Array(15).fill(0)
    for (const p of pts) if (p.X) k[p.c]++
    for (const p of byq)
      if (k[p.c] < 110 && !p.X && C[p.c] && (nw === undefined || p.c === nw || near(p.c, nw) > 0.85)) {
        depth(p)
        if (p.X) k[p.c]++
      }
  }
  fill()
  let info = settle([
    [10, 1],
    [6, 1]
  ])
  log('두 장의 점', info?.n2)
  if (only) return info?.n2 ?? 0
  const fail = {}
  while (order.length < ids.length) {
    const cand = []
    for (const c of ids) {
      if (C[c]) continue
      const L = pairsOf(c)
      if (L.length < 8) continue
      // 가장 가까운 붙은 사진에서 안내의 각도만큼 옮긴 자리에서 출발한다.
      const o = order.slice().sort((a, b) => dot(plan[b].c, plan[c].c) - dot(plan[a].c, plan[c].c))[0],
        T = mul(tr(C[o].R), plan[o].R),
        B0 = {R: mul(plan[c].R, tr(T)), c: app(T, sub(plan[c].c, plan[o].c)).map((v, k) => v + C[o].c[k]), f: F0},
        r = pnp(B0, L, seed * 100 + c, 250),
        sh = rng(c + 5),
        z = L.map(x => [...x])
      for (let k = z.length - 1; k > 0; k--) {
        const j = (sh() * (k + 1)) | 0
        ;[z[k][0], z[j][0]] = [z[j][0], z[k][0]]
      }
      const n = pnp(B0, z, seed * 100 + c + 50, 120)[0]
      if (r[1]) cand.push([r[0] / (n + 1.5), c, r, n, L.length])
    }
    cand.sort((a, b) => b[0] - a[0])
    const P0 = pts.filter(p => p.X && C[p.c]),
      R = rng(order.length)
    const tried = []
    for (const [s, c, r, n, m] of cand.slice(0, 6)) {
      const P = P0.filter(p => dot(plan[p.c].c, plan[c].c) / 1.44 > 0.6)
        .sort(() => R() - 0.5)
        .slice(0, 160)
      let best = [0]
      for (const [, B] of r[2].slice(0, 10)) {
        const q = probe(c, B, P)
        if (q[0] > best[0]) best = q
      }
      tried.push([best[0], c, best[1], best[2]])
    }
    tried.sort((a, b) => b[0] - a[0])
    const b = tried[0],
      note = tried.map(x => x[1] + 1 + ':' + x[0] + '/' + (x[3] ?? 0)).join(' ')
    if (!b || b[0] < 12) {
      log('더 붙일 수 없음', note)
      break
    }
    C[b[1]] = b[2]
    order.push(b[1])
    fill(b[1])
    info = settle([
      [10, 1],
      [5, 1]
    ])
    log('+', b[1] + 1, '확인한 점', note, '| 세 장+', info.n3, '이 사진', info.per[b[1]])
  }
  for (let round = 0; round < 2; round++) {
    let ch = 0
    for (const c of order
      .slice()
      .sort((a, b) => info.per[a] - info.per[b])
      .slice(0, round ? 5 : 15)) {
      // 이 사진을 뺀 나머지로만 확인된 점에 다시 맞춰 본다.
      const P = pts
        .filter(p => p.X && p.c !== c && p.o.filter(o => o[0] !== c).length >= 1)
        .sort((a, b) => b.o.length - a.o.length)
        .filter(p => dot(plan[p.c].c, plan[c].c) / 1.44 > 0.6)
        .slice(0, 220)
      const now = probe(c, C[c], P),
        L = pairsOf(c).filter(x => P.some(p => p.X === x[0]))
      if (L.length < 8) continue
      const o = order.filter(k => k !== c).sort((a, b) => dot(plan[b].c, plan[c].c) - dot(plan[a].c, plan[c].c))[0],
        T = mul(tr(C[o].R), plan[o].R),
        B0 = {R: mul(plan[c].R, tr(T)), c: app(T, sub(plan[c].c, plan[o].c)).map((v, k) => v + C[o].c[k]), f: F0}
      let best = [0]
      for (const [, B] of pnp(B0, L, seed * 77 + c, 250)[2].slice(0, 10)) {
        const q = probe(c, B, P)
        if (q[0] > best[0]) best = q
      }
      if (best[0] > 1.15 * now[0] + 2) {
        ch++
        log('다시 붙임', c + 1, now[0], '→', best[0])
        C[c] = best[1]
        for (const p of pts) if (p.c === c) p.X = null
      }
    }
    if (!ch) break
    fill()
    info = settle([
      [8, 1],
      [5, 1]
    ])
  }
  // 마지막: 점을 모두 새로 구해 다듬는다.
  const many = cap => {
    for (const p of pts) p.X = null
    const k = new Array(15).fill(0)
    for (const p of byq)
      if (C[p.c] && p.l <= 2 && k[p.c] < cap) {
        depth(p)
        if (p.X) k[p.c]++
      }
  }
  many(170)
  info = settle(
    [
      [6, 2],
      [4, 2]
    ],
    1.2
  )
  many(170)
  info = settle(
    [
      [4, 2],
      [3, 2],
      [3, 2]
    ],
    1
  )
  pts.push(...more)
  byq.push(...more)
  for (const r of [3, 2, 2]) {
    many(600 + (more.length ? 600 : 0))
    info = settle(
      [
        [r, 2],
        [r, 2]
      ],
      1
    )
  }
  // 두 장에서만 보이는 점도 더해 한 번 더 맞춘다.
  for (let i = 0; i < lone; i++) {
    const keep = settle([[2, 1]], 1)
    if (!keep) break
    info = {...keep, n3: info.n3}
    many(1200)
  }
  info.foc = C.map(c => c?.f)
  const use = C.map(c => !!c)
  while (use.length < 15) use.push(false)
  return {C: [...Array(15)].map((_, i) => C[i] ?? plan[i]), use: [...Array(15)].map((_, i) => !!C[i]), order, ...info}
}
export {pyr}
