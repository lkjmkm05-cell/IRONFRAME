// 새 면을 가볍게: 모서리를 하나씩 합치되 모양과 색이 덜 변하는 것부터.
export function lean({X: X0, J: J0, C: C0}, want) {
  const X = Float64Array.from(X0),
    J = J0.slice(),
    n = X.length / 3,
    nf = J.length / 3,
    CW = 0.00004,
    C = Float64Array.from({length: 3 * n}, (_, i) => C0[4 * ((i / 3) | 0) + (i % 3)] / 255)
  // 꼭짓점마다 면까지의 거리 제곱을 재는 식(대칭 4x4)
  const Q = new Float64Array(10 * n),
    addQ = (i, a, b, c, d, w) => {
      const o = 10 * i
      Q[o] += w * a * a
      Q[o + 1] += w * a * b
      Q[o + 2] += w * a * c
      Q[o + 3] += w * a * d
      Q[o + 4] += w * b * b
      Q[o + 5] += w * b * c
      Q[o + 6] += w * b * d
      Q[o + 7] += w * c * c
      Q[o + 8] += w * c * d
      Q[o + 9] += w * d * d
    }
  const alive = new Uint8Array(nf).fill(1),
    vf = Array.from({length: n}, () => []),
    ec = new Map(),
    ek = (a, b) => (a < b ? a * n + b : b * n + a),
    AREA = new Float64Array(n)
  let left = 0
  for (let t = 0; t < nf; t++) {
    const [a, b, c] = [J[3 * t], J[3 * t + 1], J[3 * t + 2]]
    if (a === b || b === c || a === c) {
      alive[t] = 0
      continue
    }
    left++
    const u = [0, 1, 2].map(k => X[3 * b + k] - X[3 * a + k]),
      v = [0, 1, 2].map(k => X[3 * c + k] - X[3 * a + k]),
      m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      l = Math.hypot(...m)
    for (const i of [a, b, c]) vf[i].push(t)
    if (l) {
      const N = m.map(x => x / l),
        d = -(N[0] * X[3 * a] + N[1] * X[3 * a + 1] + N[2] * X[3 * a + 2])
      for (const i of [a, b, c]) {
        addQ(i, ...N, d, l / 6)
        AREA[i] += l / 6
      }
    }
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a]
    ]) {
      const k = ek(p, q)
      ec.set(k, (ec.get(k) ?? 0) + 1)
    }
  }
  // 가장자리는 세워 둔 벽으로 지킨다
  for (let t = 0; t < nf; t++)
    if (alive[t])
      for (let k = 0; k < 3; k++) {
        const a = J[3 * t + k],
          b = J[3 * t + ((k + 1) % 3)],
          c = J[3 * t + ((k + 2) % 3)]
        if (ec.get(ek(a, b)) !== 1) continue
        const e = [0, 1, 2].map(j => X[3 * b + j] - X[3 * a + j]),
          L = Math.hypot(...e) || 1,
          w = [0, 1, 2].map(j => X[3 * c + j] - X[3 * a + j]),
          d = (e[0] * w[0] + e[1] * w[1] + e[2] * w[2]) / L / L,
          m = w.map((v, j) => v - d * e[j]),
          l = Math.hypot(...m)
        if (!l) continue
        const N = m.map(v => v / l),
          D = -(N[0] * X[3 * a] + N[1] * X[3 * a + 1] + N[2] * X[3 * a + 2])
        addQ(a, ...N, D, L * L * 3)
        addQ(b, ...N, D, L * L * 3)
      }
  const err = (q, x, y, z) =>
      q[0] * x * x +
      2 * q[1] * x * y +
      2 * q[2] * x * z +
      2 * q[3] * x +
      q[4] * y * y +
      2 * q[5] * y * z +
      2 * q[6] * y +
      q[7] * z * z +
      2 * q[8] * z +
      q[9],
    q = new Float64Array(10),
    out = [0, 0, 0]
  function cost(a, b) {
    for (let k = 0; k < 10; k++) q[k] = Q[10 * a + k] + Q[10 * b + k]
    let best = Infinity,
      bt = 0.5
    for (const t of [0, 0.5, 1]) {
      const x = X[3 * a] * (1 - t) + X[3 * b] * t,
        y = X[3 * a + 1] * (1 - t) + X[3 * b + 1] * t,
        z = X[3 * a + 2] * (1 - t) + X[3 * b + 2] * t,
        e = Math.max(0, err(q, x, y, z))
      if (e < best) {
        best = e
        bt = t
      }
    }
    const dc = (C[3 * a] - C[3 * b]) ** 2 + (C[3 * a + 1] - C[3 * b + 1]) ** 2 + (C[3 * a + 2] - C[3 * b + 2]) ** 2
    const l = (X[3 * a] - X[3 * b]) ** 2 + (X[3 * a + 1] - X[3 * b + 1]) ** 2 + (X[3 * a + 2] - X[3 * b + 2]) ** 2
    return [best + CW * dc * Math.min(AREA[a], AREA[b]) + 1e-9 * l, bt]
  }
  // 더미(가장 싼 모서리부터)
  let cap = ec.size * 2 + 1024,
    hc = new Float64Array(cap),
    ha = new Int32Array(cap),
    hb = new Int32Array(cap),
    hs = new Int32Array(cap),
    hn = 0
  const st = new Int32Array(n)
  const grow = () => {
    cap *= 2
    const g = (T, o) => {
      const r = new T(cap)
      r.set(o)
      return r
    }
    hc = g(Float64Array, hc)
    ha = g(Int32Array, ha)
    hb = g(Int32Array, hb)
    hs = g(Int32Array, hs)
  }
  const push = (c, a, b) => {
    if (hn === cap) grow()
    let i = hn++
    const s = st[a] + st[b]
    while (i) {
      const p = (i - 1) >> 1
      if (hc[p] <= c) break
      hc[i] = hc[p]
      ha[i] = ha[p]
      hb[i] = hb[p]
      hs[i] = hs[p]
      i = p
    }
    hc[i] = c
    ha[i] = a
    hb[i] = b
    hs[i] = s
  }
  const pop = () => {
    const r = [hc[0], ha[0], hb[0], hs[0]]
    hn--
    const c = hc[hn],
      a = ha[hn],
      b = hb[hn],
      s = hs[hn]
    let i = 0
    for (;;) {
      let k = 2 * i + 1
      if (k >= hn) break
      if (k + 1 < hn && hc[k + 1] < hc[k]) k++
      if (hc[k] >= c) break
      hc[i] = hc[k]
      ha[i] = ha[k]
      hb[i] = hb[k]
      hs[i] = hs[k]
      i = k
    }
    hc[i] = c
    ha[i] = a
    hb[i] = b
    hs[i] = s
    return r
  }
  for (const k of ec.keys()) {
    const a = Math.floor(k / n),
      b = k % n
    push(cost(a, b)[0], a, b)
  }
  ec.clear()
  const dead = new Uint8Array(n),
    nrm = (a, b, c) => {
      const u = [0, 1, 2].map(k => b[k] - a[k]),
        v = [0, 1, 2].map(k => c[k] - a[k])
      return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    },
    P = i => [X[3 * i], X[3 * i + 1], X[3 * i + 2]]
  while (left > +want && hn) {
    const [, a, b, s] = pop()
    if (dead[a] || dead[b] || s !== st[a] + st[b]) continue
    const [, t] = cost(a, b),
      p = [0, 1, 2].map(k => X[3 * a + k] * (1 - t) + X[3 * b + k] * t)
    const na = new Set(),
      nb = new Set()
    for (const f of vf[a]) if (alive[f]) for (let k = 0; k < 3; k++) na.add(J[3 * f + k])
    for (const f of vf[b]) if (alive[f]) for (let k = 0; k < 3; k++) nb.add(J[3 * f + k])
    let com = 0
    for (const i of na) if (nb.has(i) && i !== a && i !== b) com++
    if (com > 2) continue
    let bad = false
    for (const [i, o] of [
      [a, b],
      [b, a]
    ])
      for (const f of vf[i]) {
        if (!alive[f]) continue
        const v = [J[3 * f], J[3 * f + 1], J[3 * f + 2]]
        if (v.includes(o)) continue
        const w = v.map(P),
          m = nrm(...w),
          r = nrm(...v.map((x, k) => (x === i ? p : w[k]))),
          d = m[0] * r[0] + m[1] * r[1] + m[2] * r[2]
        if (d < 0.2 * Math.hypot(...m) * Math.hypot(...r)) {
          bad = true
          break
        }
      }
    if (bad) continue
    const wa = AREA[a] + 1e-12,
      wb = AREA[b] + 1e-12
    for (let k = 0; k < 3; k++) {
      X[3 * a + k] = p[k]
      C[3 * a + k] = (C[3 * a + k] * wa + C[3 * b + k] * wb) / (wa + wb)
    }
    AREA[a] += AREA[b]
    for (let k = 0; k < 10; k++) Q[10 * a + k] += Q[10 * b + k]
    dead[b] = 1
    st[a]++
    for (const f of vf[b]) {
      if (!alive[f]) continue
      for (let k = 0; k < 3; k++) if (J[3 * f + k] === b) J[3 * f + k] = a
      if (J[3 * f] === J[3 * f + 1] || J[3 * f + 1] === J[3 * f + 2] || J[3 * f] === J[3 * f + 2]) {
        alive[f] = 0
        left--
      } else vf[a].push(f)
    }
    vf[a] = vf[a].filter(f => alive[f])
    vf[b] = []
    const nn = new Set()
    for (const f of vf[a]) for (let k = 0; k < 3; k++) if (J[3 * f + k] !== a) nn.add(J[3 * f + k])
    for (const i of nn) push(cost(a, i)[0], a, i)
  }
  const id = new Int32Array(n).fill(-1),
    X2 = [],
    C2 = [],
    J2 = []
  for (let t = 0; t < nf; t++)
    if (alive[t])
      for (let k = 0; k < 3; k++) {
        const i = J[3 * t + k]
        if (id[i] < 0) {
          id[i] = X2.length / 3
          X2.push(X[3 * i], X[3 * i + 1], X[3 * i + 2])
          C2.push(255 * C[3 * i], 255 * C[3 * i + 1], 255 * C[3 * i + 2], 255)
        }
        J2.push(id[i])
      }
  return {X: Float32Array.from(X2), J: Uint32Array.from(J2), C: Uint8Array.from(C2, Math.round)}
}
