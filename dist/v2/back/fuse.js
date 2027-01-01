// 사진마다 잰 깊이를 한 공간에 모아 머리 하나로 합친다. 실제로 잰 곳은 크게, 채워 넣은 곳은 작게 믿는다.
import {W, N, proj, cl, mid, G, RR, lift, reach} from './depth.js'
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  len = a => Math.hypot(a[0], a[1], a[2])
const centre = () => [mid[0], mid[1], mid[2] + lift]
// 배경 분리 AI의 윤곽. 경계 둘레 몇 화소는 판단하지 않는다(1 로봇, 0 배경, 2 모름). 윤곽은 사진의 절반 크기다.
function masks(cams, use, list, w, h) {
  return use.map(i => {
    const m = list[i],
      c = cams[i],
      o = new Uint8Array(N),
      r = new Uint8Array(N)
    for (let y = 0; y < W; y++)
      for (let x = 0; x < W; x++) {
        const X = Math.floor((c.x0 + (x + 0.5) / c.s) / 2),
          Y = Math.floor((c.y0 + (y + 0.5) / c.s) / 2)
        o[y * W + x] = X >= 0 && Y >= 0 && X < w && Y < h ? m[Y * w + X] : 0
      }
    const out = new Uint8Array(N),
      st = []
    for (let k = 0; k < W; k++)
      for (const q of [k, (W - 1) * W + k, k * W, k * W + W - 1])
        if (!o[q] && !out[q]) {
          out[q] = 1
          st.push(q)
        }
    while (st.length) {
      const q = st.pop(),
        x = q % W
      for (const p of [x ? q - 1 : -1, x < W - 1 ? q + 1 : -1, q - W, q + W])
        if (p >= 0 && p < N && !o[p] && !out[p]) {
          out[p] = 1
          st.push(p)
        }
    }
    for (let q = 0; q < N; q++) o[q] = out[q] ? 0 : 1
    for (let y = 0; y < W; y++)
      for (let x = 0; x < W; x++) {
        let a = 0,
          n = 0
        for (let j = -2; j <= 2; j++)
          for (let k = -2; k <= 2; k++) {
            const u = x + k,
              v = y + j
            if (u < 0 || v < 0 || u >= W || v >= W) continue
            a += o[v * W + u]
            n++
          }
        r[y * W + x] = a === n ? 1 : a === 0 ? 0 : 2
      }
    return r
  })
}
// 여러 사진이 함께 잰 점을 배경이라고 하는 윤곽은 버린다.
function trust(cams, use, F, K) {
  const X = []
  use.forEach((i, k) => {
    const c = cams[i]
    for (let q = 0; q < N; q += 7)
      if (F[k].D[q] === 0) {
        const x = q % W,
          y = (q / W) | 0,
          p = at(c, x, y, F[k].d[q])
        if (len(sub(p, mid)) < reach) X.push([p, k])
      }
  })
  const r = K.map((m, k) => {
    let a = 0,
      n = 0
    for (const [p, o] of X) {
      if (cams[use[o]].R[6] * cams[use[k]].R[6] + cams[use[o]].R[7] * cams[use[k]].R[7] + cams[use[o]].R[8] * cams[use[k]].R[8] < 0.8) continue
      const [u, v] = proj(cams[use[k]], p),
        q = Math.round(v) * W + Math.round(u)
      if (u < 3 || v < 3 || u > W - 4 || v > W - 4) continue
      n++
      if (m[q] !== 0) a++
    }
    return a / n
  })
  return K.map((m, k) => (r[k] > 0.9 ? m : null))
}
function volume(cams, use, F, {tr = 0.01, far = 0.03, free = 0.5, K = null, bg = 1.5} = {}) {
  const vc = centre(),
    VS = (2 * RR) / G
  const Bn = new Uint8Array(G ** 3),
    Fn = new Uint8Array(G ** 3)
  const T = new Float32Array(G ** 3),
    A = new Float32Array(G ** 3)
  use.forEach((i, k) => {
    const c = cams[i],
      {d, D} = F[k],
      R = c.R,
      o = [0, 1, 2].map(a => vc[a] - RR + VS / 2 - c.c[a]),
      cf = new Float32Array(N)
    for (let q = 0; q < N; q++) cf[q] = D[q] === 0 ? 1 : Math.max(far, 0.35 * Math.exp(-D[q] / 7))
    for (let z = 0; z < G; z++)
      for (let y = 0; y < G; y++) {
        let X = o[0],
          Y = o[1] + y * VS,
          Z = o[2] + z * VS,
          a = R[0] * X + R[1] * Y + R[2] * Z,
          b = R[3] * X + R[4] * Y + R[5] * Z,
          e = R[6] * X + R[7] * Y + R[8] * Z
        for (let x = 0; x < G; x++, a += R[0] * VS, b += R[3] * VS, e += R[6] * VS) {
          const u = Math.round(c.cx + (c.f * a) / e - 0.5),
            v = Math.round(c.cy + (c.f * b) / e - 0.5)
          if (u < 3 || v < 3 || u > W - 4 || v > W - 4) continue
          const q = v * W + u
          if (K && K[k] && K[k][q] === 0 && D[q] > 4) {
            const j = (z * G + y) * G + x
            Bn[j]++
            continue
          }
          if (K && K[k] && K[k][q] === 1) Fn[(z * G + y) * G + x]++
          const s = d[q] - e
          if (s < -tr) continue
          const t = s / tr,
            w = cf[q] * (t > 1 ? free : 1),
            j = (z * G + y) * G + x
          T[j] += w * Math.min(1, t)
          A[j] += w
        }
      }
  })
  for (let j = 0; j < T.length; j++)
    if (Bn[j] && (Bn[j] > 1 || Fn[j] < 2)) {
      T[j] += bg * Bn[j]
      A[j] += bg * Bn[j]
    }
  for (let j = 0; j < T.length; j++) T[j] = A[j] > 0 ? T[j] / A[j] : 1
  return {T, A}
}
// 믿는 정도를 지키며 살짝 고르게 한다.
function smooth({T, A}, it) {
  const B = new Float32Array(T.length)
  for (let n = 0; n < it; n++) {
    for (let z = 1; z < G - 1; z++)
      for (let y = 1; y < G - 1; y++)
        for (let x = 1; x < G - 1; x++) {
          const j = (z * G + y) * G + x
          if (!A[j] || Math.abs(T[j]) >= 0.999) {
            B[j] = T[j]
            continue
          }
          let s = 0,
            w = 0
          for (const o of [1, -1, G, -G, G * G, -G * G]) {
            const a = Math.min(1, A[j + o]) * (Math.abs(T[j + o]) < 0.999 ? 1 : 0.3)
            s += a * T[j + o]
            w += a
          }
          const k = 0.5 / (0.5 + Math.min(3, A[j]))
          B[j] = w ? T[j] * (1 - k) + (k * s) / w : T[j]
        }
    T.set(B)
  }
}
function mesh({T, A}, amin = 0.05, keep = 1500) {
  const vc = centre(),
    VS = (2 * RR) / G
  const id = new Int32Array(G ** 3).fill(-1),
    P = [],
    I = [],
    ok = j => A[j] > amin
  const C = [0, 1, G, G + 1, G * G, G * G + 1, G * G + G, G * G + G + 1],
    ED = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7]
    ]
  for (let z = 0; z < G - 1; z++)
    for (let y = 0; y < G - 1; y++)
      for (let x = 0; x < G - 1; x++) {
        const j = (z * G + y) * G + x
        let m = 0,
          bad = 0
        for (let k = 0; k < 8; k++) {
          if (!ok(j + C[k])) {
            bad = 1
            break
          }
          if (T[j + C[k]] < 0) m |= 1 << k
        }
        if (bad || !m || m === 255) continue
        let n = 0,
          p = [0, 0, 0]
        for (const [a, b] of ED) {
          const s = T[j + C[a]],
            t = T[j + C[b]]
          if (s < 0 === t < 0) continue
          const f = s / (s - t)
          for (let k = 0; k < 3; k++) p[k] += ((a >> k) & 1) + f * (((b >> k) & 1) - ((a >> k) & 1))
          n++
        }
        id[j] = P.length / 3
        P.push(...[x, y, z].map((v, k) => vc[k] - RR + VS / 2 + (v + p[k] / n) * VS))
      }
  for (let z = 1; z < G - 1; z++)
    for (let y = 1; y < G - 1; y++)
      for (let x = 1; x < G - 1; x++) {
        const j = (z * G + y) * G + x
        for (const [o, a, b] of [
          [1, G, G * G],
          [G, G * G, 1],
          [G * G, 1, G]
        ]) {
          const s = T[j],
            t = T[j + o]
          if (s < 0 === t < 0 || !ok(j) || !ok(j + o)) continue
          const q = [id[j - a - b], id[j - b], id[j], id[j - a]]
          if (q.some(v => v < 0)) continue
          s < 0 ? I.push(q[0], q[1], q[2], q[0], q[2], q[3]) : I.push(q[0], q[2], q[1], q[0], q[3], q[2])
        }
      }
  // 떠 있는 작은 조각을 버린다.
  const par = Int32Array.from({length: P.length / 3}, (_, i) => i),
    fd = x => {
      while (par[x] !== x) x = par[x] = par[par[x]]
      return x
    }
  for (let t = 0; t < I.length; t += 3) {
    par[fd(I[t])] = fd(I[t + 1])
    par[fd(I[t + 1])] = fd(I[t + 2])
  }
  const cnt = new Map()
  for (let t = 0; t < I.length; t += 3) {
    const r = fd(I[t])
    cnt.set(r, (cnt.get(r) ?? 0) + 1)
  }
  const J = []
  for (let t = 0; t < I.length; t += 3) if (cnt.get(fd(I[t])) >= Math.max(keep, (0.03 * I.length) / 3)) J.push(I[t], I[t + 1], I[t + 2])
  return {P: Float32Array.from(P), I: Int32Array.from(J), parts: [...cnt.values()].filter(v => v >= Math.max(keep, (0.03 * I.length) / 3)).length}
}
function raster({P, I}, c) {
  const z = new Float32Array(N).fill(1e9),
    tri = new Int32Array(N).fill(-1),
    Q = new Float32Array(P.length)
  for (let i = 0; i < P.length; i += 3) Q.set(proj(c, [P[i], P[i + 1], P[i + 2]]), i)
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, e] = [3 * I[t], 3 * I[t + 1], 3 * I[t + 2]],
      ax = Q[a],
      ay = Q[a + 1],
      bx = Q[b],
      by = Q[b + 1],
      cx = Q[e],
      cy = Q[e + 1],
      D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if (Math.abs(D) < 1e-9) continue
    const x1 = Math.min(W - 1, Math.max(ax, bx, cx)),
      y1 = Math.min(W - 1, Math.max(ay, by, cy))
    for (let Y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); Y <= y1; Y++)
      for (let X = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); X <= x1; X++) {
        const s = ((X - ax) * (cy - ay) - (cx - ax) * (Y - ay)) / D,
          r = ((bx - ax) * (Y - ay) - (X - ax) * (by - ay)) / D
        if (s < -1e-4 || r < -1e-4 || s + r > 1.0001) continue
        const Z = Q[a + 2] * (1 - s - r) + Q[b + 2] * s + Q[e + 2] * r,
          o = Y * W + X
        if (Z < z[o]) {
          z[o] = Z
          tri[o] = t
        }
      }
  }
  return {z, tri}
}
const at = (c, x, y, z) => {
  const a = ((x + 0.5 - c.cx) / c.f) * z,
    b = ((y + 0.5 - c.cy) / c.f) * z,
    R = c.R
  return [0, 1, 2].map(k => c.c[k] + R[k] * a + R[3 + k] * b + R[6 + k] * z)
}
const normals = M => {
  const {P, I} = M,
    n = new Float32Array(P.length)
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3],
      u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]],
      v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]],
      w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) n[i + k] += w[k]
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1
    for (let k = 0; k < 3; k++) n[i + k] /= l
  }
  return n
}
function polish(M, {n1 = 8, n2 = 12, sg = 0.35} = {}) {
  const {P, I} = M,
    nv = P.length / 3,
    nf = I.length / 3,
    at0 = new Int32Array(nv + 1)
  for (const v of I) at0[v + 1]++
  for (let i = 0; i < nv; i++) at0[i + 1] += at0[i]
  const fill = at0.slice(),
    vf = new Int32Array(I.length)
  for (let t = 0; t < I.length; t++) vf[fill[I[t]]++] = (t / 3) | 0
  const nb = new Uint8Array(nv),
    ed = new Map()
  let fn = new Float32Array(3 * nf)
  const ar = new Float32Array(nf),
    face = () => {
      for (let f = 0; f < nf; f++) {
        const a = 3 * I[3 * f],
          b = 3 * I[3 * f + 1],
          c = 3 * I[3 * f + 2],
          ux = P[b] - P[a],
          uy = P[b + 1] - P[a + 1],
          uz = P[b + 2] - P[a + 2],
          vx = P[c] - P[a],
          vy = P[c + 1] - P[a + 1],
          vz = P[c + 2] - P[a + 2],
          x = uy * vz - uz * vy,
          y = uz * vx - ux * vz,
          z = ux * vy - uy * vx,
          l = Math.hypot(x, y, z) || 1e-12
        fn[3 * f] = x / l
        fn[3 * f + 1] = y / l
        fn[3 * f + 2] = z / l
        ar[f] = l
      }
    }
  face()
  for (let it = 0; it < n1; it++) {
    const o = new Float32Array(3 * nf)
    for (let f = 0; f < nf; f++) {
      let x = 0,
        y = 0,
        z = 0
      const nx = fn[3 * f],
        ny = fn[3 * f + 1],
        nz = fn[3 * f + 2]
      for (let k = 0; k < 3; k++) {
        const v = I[3 * f + k]
        for (let e = at0[v]; e < at0[v + 1]; e++) {
          const g = vf[e],
            dx = fn[3 * g] - nx,
            dy = fn[3 * g + 1] - ny,
            dz = fn[3 * g + 2] - nz,
            w = ar[g] * Math.exp(-(dx * dx + dy * dy + dz * dz) / (sg * sg))
          x += w * fn[3 * g]
          y += w * fn[3 * g + 1]
          z += w * fn[3 * g + 2]
        }
      }
      const l = Math.hypot(x, y, z) || 1
      o[3 * f] = x / l
      o[3 * f + 1] = y / l
      o[3 * f + 2] = z / l
    }
    fn = o
  }
  for (let it = 0; it < n2; it++) {
    const Q = P.slice()
    for (let v = 0; v < nv; v++) {
      const n = at0[v + 1] - at0[v]
      if (!n) continue
      let x = 0,
        y = 0,
        z = 0
      for (let e = at0[v]; e < at0[v + 1]; e++) {
        const f = vf[e],
          a = 3 * I[3 * f],
          b = 3 * I[3 * f + 1],
          c = 3 * I[3 * f + 2],
          s =
            fn[3 * f] * ((Q[a] + Q[b] + Q[c]) / 3 - Q[3 * v]) +
            fn[3 * f + 1] * ((Q[a + 1] + Q[b + 1] + Q[c + 1]) / 3 - Q[3 * v + 1]) +
            fn[3 * f + 2] * ((Q[a + 2] + Q[b + 2] + Q[c + 2]) / 3 - Q[3 * v + 2])
        x += s * fn[3 * f]
        y += s * fn[3 * f + 1]
        z += s * fn[3 * f + 2]
      }
      P[3 * v] += x / n
      P[3 * v + 1] += y / n
      P[3 * v + 2] += z / n
    }
  }
  return M
}
// 면을 한 번 쪼개 사진의 결을 살리고, 점마다 잘 보이는 사진의 색을 섞어 굳힌다.
function colour(M, S) {
  const P = [...M.P],
    n = [...M.n],
    I = [],
    E = new Map(),
    m = (a, b) => {
      const k = Math.min(a, b) * 4194304 + Math.max(a, b)
      let v = E.get(k)
      if (v === undefined) {
        v = P.length / 3
        for (let h = 0; h < 3; h++) P.push((P[3 * a + h] + P[3 * b + h]) / 2)
        const q = [0, 1, 2].map(h => n[3 * a + h] + n[3 * b + h]),
          l = Math.hypot(...q) || 1
        n.push(q[0] / l, q[1] / l, q[2] / l)
        E.set(k, v)
      }
      return v
    }
  for (let t = 0; t < M.I.length; t += 3) {
    const [a, b, c] = [M.I[t], M.I[t + 1], M.I[t + 2]],
      x = m(a, b),
      y = m(b, c),
      z = m(c, a)
    I.push(a, x, z, b, y, x, c, z, y, x, y, z)
  }
  const nv = P.length / 3,
    C = new Uint8Array(4 * nv)
  for (let i = 0; i < nv; i++) {
    const X = P.slice(3 * i, 3 * i + 3),
      s = [0, 0, 0]
    let w0 = 0
    for (const s0 of S) {
      const [u, v, d] = proj(s0.c, X)
      if (u < 2 || v < 2 || u > W - 4 || v > W - 4) continue
      const U = Math.round(u),
        V = Math.round(v)
      if (d > s0.z[V * W + U] + 0.005 || (s0.m && s0.m[V * W + U] !== 1)) continue
      const g = [0, 1, 2].map(k => s0.c.c[k] - X[k]),
        l = Math.hypot(...g),
        cs = (g[0] * n[3 * i] + g[1] * n[3 * i + 1] + g[2] * n[3 * i + 2]) / l
      if (cs < 0.1) continue
      const w = cs ** 6,
        x = u | 0,
        y = v | 0,
        a = u - x,
        b = v - y
      for (let k = 0; k < 3; k++) {
        const q = (x, y) => s0.I[3 * (y * W + x) + k]
        s[k] += w * ((q(x, y) * (1 - a) + q(x + 1, y) * a) * (1 - b) + (q(x, y + 1) * (1 - a) + q(x + 1, y + 1) * a) * b)
      }
      w0 += w
    }
    if (w0 < 1e-8) continue
    for (let k = 0; k < 3; k++) C[4 * i + k] = s[k] / w0
    C[4 * i + 3] = 255
  }
  const J = Int32Array.from(I)
  for (let it = 0; it < 12; it++) {
    const D = C.slice()
    for (let t = 0; t < J.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = J[t + k],
          b = J[t + ((k + 1) % 3)]
        for (const [p, q] of [
          [a, b],
          [b, a]
        ])
          if (!C[4 * p + 3] && D[4 * q + 3] && !D[4 * p + 3]) {
            D.copyWithin(4 * p, 4 * q, 4 * q + 4)
          }
      }
    C.set(D)
  }
  return {P: Float32Array.from(P), I: J, C}
}
export function merge({cams, fills, pictures, masks: list, width, height}) {
  const use = cams.map((_, i) => i),
    K = trust(cams, use, fills, masks(cams, use, list, width, height)),
    V = volume(cams, use, fills, {K})
  smooth(V, 8)
  const M = mesh(V, 0.02)
  if (!M.I.length) throw Error('머리 모양을 만들지 못했습니다.')
  polish(M, {n1: 10, n2: 14})
  M.n = normals(M)
  return colour(
    M,
    use.map(i => ({c: cams[i], I: pictures[i], z: raster(M, cams[i]).z, m: K[i]}))
  )
}
