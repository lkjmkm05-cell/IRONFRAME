// 뒤쪽 머리 계산이 함께 쓰는 회전, 카메라, 방정식 풀이. 화소와 숫자만 다루므로 Node에서도 그대로 돈다.
// 사진은 대각선이 2,500화소가 되게 맞춰 들어온다.
export let F0 = 2658,
  CX = 750,
  CY = 1000
export function lens({width, height, focal}) {
  F0 = focal
  CX = width / 2
  CY = height / 2
}
export const mul = (A, B) => {
  const o = new Array(9).fill(0)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[3 * i + j] += A[3 * i + k] * B[3 * k + j]
  return o
}
export const app = (R, v) => [0, 1, 2].map(i => R[3 * i] * v[0] + R[3 * i + 1] * v[1] + R[3 * i + 2] * v[2]),
  tr = R => [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]]
export const exp = w => {
  const t = Math.hypot(...w),
    a = t < 1e-9 ? 1 : Math.sin(t) / t,
    b = t < 1e-9 ? 0.5 : (1 - Math.cos(t)) / t / t,
    [x, y, z] = w
  return [
    1 - b * (y * y + z * z),
    b * x * y - a * z,
    b * x * z + a * y,
    b * x * y + a * z,
    1 - b * (x * x + z * z),
    b * y * z - a * x,
    b * x * z - a * y,
    b * y * z + a * x,
    1 - b * (x * x + y * y)
  ]
}
// 카메라: R은 세계→카메라(x 오른쪽, y 아래, z 앞), c는 중심
export function solve(A, b, n) {
  for (let i = 0; i < n; i++) {
    let p = i
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r * n + i]) > Math.abs(A[p * n + i])) p = r
    if (p !== i) {
      for (let c = i; c < n; c++) {
        const t = A[i * n + c]
        A[i * n + c] = A[p * n + c]
        A[p * n + c] = t
      }
      const t = b[i]
      b[i] = b[p]
      b[p] = t
    }
    const d = A[i * n + i] || 1e-12
    for (let r = i + 1; r < n; r++) {
      const m = A[r * n + i] / d
      if (!m) continue
      for (let c = i; c < n; c++) A[r * n + c] -= m * A[i * n + c]
      b[r] -= m * b[i]
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let c = i + 1; c < n; c++) b[i] -= A[i * n + c] * b[c]
    b[i] /= A[i * n + i] || 1e-12
  }
  return b
}
export const move = (C, d) => ({R: mul(exp(d.slice(0, 3)), C.R), c: C.c.map((v, k) => v + d[3 + k]), f: C.f})
export function fund(A, B) {
  const R = mul(B.R, tr(A.R)),
    t = app(
      B.R,
      A.c.map((v, k) => v - B.c[k])
    ),
    T = [0, -t[2], t[1], t[2], 0, -t[0], -t[1], t[0], 0],
    E = mul(T, R)
  const ka = [1 / A.f, 0, -CX / A.f, 0, 1 / A.f, -CY / A.f, 0, 0, 1],
    kb = [1 / B.f, 0, 0, 0, 1 / B.f, 0, -CX / B.f, -CY / B.f, 1]
  return mul(kb, mul(E, ka))
}
export const samp = (F, p, q) => {
  const a = F[0] * p[0] + F[1] * p[1] + F[2],
    b = F[3] * p[0] + F[4] * p[1] + F[5],
    c = F[6] * p[0] + F[7] * p[1] + F[8],
    d = F[0] * q[0] + F[3] * q[1] + F[6],
    e = F[1] * q[0] + F[4] * q[1] + F[7]
  return (q[0] * a + q[1] * b + c) / Math.sqrt(a * a + b * b + d * d + e * e)
}
// 회전 행렬을 축과 각도로 되돌린다
const logR = M => {
  const c = Math.max(-1, Math.min(1, (M[0] + M[4] + M[8] - 1) / 2)),
    t = Math.acos(c)
  if (t > 3.13) {
    const a = [0, 1, 2].map(k => Math.sqrt(Math.max(0, (M[4 * k] + 1) / 2))),
      i = a.indexOf(Math.max(...a))
    for (let k = 0; k < 3; k++) if (k !== i && M[3 * i + k] + M[3 * k + i] < 0) a[k] = -a[k]
    return a.map(v => v * t)
  }
  const k = t < 1e-6 ? 0.5 : t / 2 / Math.sin(t)
  return [k * (M[7] - M[5]), k * (M[2] - M[6]), k * (M[3] - M[1])]
}
export function rng(s) {
  return () => {
    s |= 0
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const ray = (C, x, y) => app(tr(C.R), [(x - CX) / C.f, (y - CY) / C.f, 1])
// 머리 뒤를 정면으로 본 네 장의 대략적인 각도: 뒤, 오른쪽 뒤, 왼쪽 뒤, 더 위
export const P4 = [
  [0, 38],
  [28, 42],
  [-30, 40],
  [-6, 60]
]
export const look = i => {
  const [A, E] = P4[i % 4],
    a = (A * Math.PI) / 180,
    e = (E * Math.PI) / 180,
    z = [-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)],
    x = [Math.cos(a), 0, -Math.sin(a)],
    y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
  return {R: [...x, ...y, ...z], c: z.map(t => -t * 1.2)}
}
export const proj = (C, X) => {
  const v = app(
    C.R,
    X.map((t, k) => t - C.c[k])
  )
  return [CX + (C.f * v[0]) / v[2], CY + (C.f * v[1]) / v[2], v[2]]
}
// obs: [카메라, 점, x, y, 무게]. 점을 소거해 카메라만 푼다.
export function ba(C, X, obs, {sig = 3, it = 30, prior, wp = 0, focal = false} = {}) {
  const m = C.length,
    P = focal ? 7 : 6,
    n = m * P
  let lam = 1e-3,
    cost = 1 / 0
  const res = (C, X) => {
    let s = 0
    for (const [c, p, x, y, w = 1, z = sig] of obs) {
      const q = proj(C[c], X[p]),
        e = ((q[0] - x) ** 2 + (q[1] - y) ** 2) / z / z
      s += q[2] > 0 ? (w * e) / (1 + e) : w
    }
    if (prior)
      C.forEach((c, i) => {
        for (let k = 0; k < 3; k++) s += wp * (c.c[k] - prior[i].c[k]) ** 2
      })
    if (focal) for (const c of C) s += ((c.f / 2658 - 1) / 0.02) ** 2 * 0.5
    return s
  }
  cost = res(C, X)
  const by = X.map(() => [])
  obs.forEach((o, i) => by[o[1]].push(i))
  for (let t = 0; t < it; t++) {
    const A = new Float64Array(n * n),
      g = new Float64Array(n),
      back = []
    for (let p = 0; p < X.length; p++) {
      const V = new Float64Array(9),
        gv = [0, 0, 0],
        W = []
      for (const o of by[p]) {
        const [c, , x, y, w0 = 1, z = sig] = obs[o],
          cam = C[c],
          v = app(
            cam.R,
            X[p].map((t, k) => t - cam.c[k])
          ),
          f = cam.f,
          iz = 1 / v[2],
          ex = CX + f * v[0] * iz - x,
          ey = CY + f * v[1] * iz - y,
          r = (ex * ex + ey * ey) / z / z,
          w = w0 / (1 + r) ** 2 / z / z
        const du = [f * iz, 0, -f * v[0] * iz * iz],
          dv = [0, f * iz, -f * v[1] * iz * iz],
          R = cam.R,
          px = d => [0, 1, 2].map(k => d[0] * R[k] + d[1] * R[3 + k] + d[2] * R[6 + k]),
          Xu = px(du),
          Xv = px(dv),
          ro = d => [v[1] * d[2] - v[2] * d[1], v[2] * d[0] - v[0] * d[2], v[0] * d[1] - v[1] * d[0]],
          Ju = [...ro(du), -Xu[0], -Xu[1], -Xu[2]],
          Jv = [...ro(dv), -Xv[0], -Xv[1], -Xv[2]]
        if (focal) {
          Ju.push(v[0] * iz * 1000)
          Jv.push(v[1] * iz * 1000)
        }
        const M = new Float64Array(P * 3)
        for (let a = 0; a < P; a++) {
          g[c * P + a] -= w * (Ju[a] * ex + Jv[a] * ey)
          for (let b = 0; b < P; b++) A[(c * P + a) * n + c * P + b] += w * (Ju[a] * Ju[b] + Jv[a] * Jv[b])
          for (let b = 0; b < 3; b++) M[a * 3 + b] = w * (Ju[a] * Xu[b] + Jv[a] * Xv[b])
        }
        for (let a = 0; a < 3; a++) {
          gv[a] -= w * (Xu[a] * ex + Xv[a] * ey)
          for (let b = 0; b < 3; b++) V[3 * a + b] += w * (Xu[a] * Xu[b] + Xv[a] * Xv[b])
        }
        W.push([c, M])
      }
      for (let a = 0; a < 3; a++) V[4 * a] = V[4 * a] * (1 + lam) + 1e-6
      const [a, b, c, d, e, f, h, i, j] = V,
        D = a * (e * j - f * i) - b * (d * j - f * h) + c * (d * i - e * h) || 1e-30,
        I = [
          (e * j - f * i) / D,
          (c * i - b * j) / D,
          (b * f - c * e) / D,
          (f * h - d * j) / D,
          (a * j - c * h) / D,
          (c * d - a * f) / D,
          (d * i - e * h) / D,
          (b * h - a * i) / D,
          (a * e - b * d) / D
        ]
      for (const [c1, M] of W) {
        const T = new Float64Array(P * 3)
        for (let a = 0; a < P; a++) for (let b = 0; b < 3; b++) T[3 * a + b] = M[3 * a] * I[b] + M[3 * a + 1] * I[3 + b] + M[3 * a + 2] * I[6 + b]
        for (let a = 0; a < P; a++) {
          g[c1 * P + a] -= T[3 * a] * gv[0] + T[3 * a + 1] * gv[1] + T[3 * a + 2] * gv[2]
        }
        for (const [c2, Q] of W)
          for (let a = 0; a < P; a++)
            for (let b = 0; b < P; b++)
              A[(c1 * P + a) * n + c2 * P + b] -= T[3 * a] * Q[3 * b] + T[3 * a + 1] * Q[3 * b + 1] + T[3 * a + 2] * Q[3 * b + 2]
      }
      back.push([I, gv, W])
    }
    for (let i = 0; i < m; i++) {
      if (prior)
        for (let k = 0; k < 3; k++) {
          A[(i * P + 3 + k) * (n + 1)] += wp
          g[i * P + 3 + k] -= wp * (C[i].c[k] - prior[i].c[k])
        }
      if (focal) {
        const s = 0.5 * (1000 / 2658 / 0.02) ** 2
        A[(i * P + 6) * (n + 1)] += s
        g[i * P + 6] -= (s * (C[i].f - 2658)) / 1000
      }
    }
    for (let i = 0; i < n; i++) A[i * (n + 1)] = A[i * (n + 1)] * (1 + lam) + 1e-6
    const d = solve(A, g, n),
      C2 = C.map((c, i) => {
        const q = move(c, [...d.slice(i * P, i * P + 6)])
        if (focal) q.f = c.f + 1000 * d[i * P + 6]
        return q
      }),
      X2 = X.map((x, p) => {
        const [I, gv, W] = back[p],
          r = [...gv]
        for (const [c, M] of W) for (let a = 0; a < P; a++) for (let b = 0; b < 3; b++) r[b] -= M[3 * a + b] * d[c * P + a]
        return x.map((t, k) => t + I[3 * k] * r[0] + I[3 * k + 1] * r[1] + I[3 * k + 2] * r[2])
      })
    const s = res(C2, X2)
    if (s < cost) {
      const done = cost - s < 1e-7 * cost
      C = C2
      X = X2
      cost = s
      lam = Math.max(1e-9, lam / 5)
      if (done) break
    } else {
      lam *= 8
      if (lam > 1e8) break
    }
  }
  return {C, X, cost}
}
export {logR}
