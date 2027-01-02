// 등과 어깨까지 나온 무늬를 몸의 뒤쪽 사진과 직접 짝지어, 뒤쪽 사진 네 장이 로봇의 어디에서 찍혔는지 찾는다.
// 머리가 작거나 등까지 길게 내려와 머리 모양만으로는 자리를 정하지 못할 때 쓴다.
import {ray, proj, exp, mul, app, tr, solve, logR, rng, CX, CY} from './math.js'

const unit = v => {
    const l = Math.hypot(...v) || 1
    return v.map(t => t / l)
  },
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  less = (a, b) => a.map((t, k) => t - b[k])

// 몸 사진의 카메라가 보는 방향. 뒤쪽 사진의 좌표는 뒤가 앞(+z)이라 반 바퀴 돌려 적는다.
export function gaze(m) {
  const z = unit([m[3], m[7], m[11]]),
    a = [m[0], m[4], m[8]],
    x = unit(a.map((t, k) => t - dot(a, z) * z[k])),
    y = cross(z, x)
  return [...x, ...y, ...z].map((t, i) => (i % 3 === 1 ? t : -t))
}
// 몸 사진에서 기체의 위쪽만 잘라 뒤쪽 사진과 비슷한 크기로 키운다. 다리는 뒤쪽 사진에 거의 나오지 않는다.
export const grow = 1.8
export function upper({rgb, mask}, width, height) {
  let a = width,
    b = 0,
    top = height,
    low = 0
  for (let q = 0; q < mask.length; q++)
    if (mask[q]) {
      const x = q % width,
        y = (q / width) | 0
      a = Math.min(a, x)
      b = Math.max(b, x)
      top = Math.min(top, y)
      low = Math.max(low, y)
    }
  if (b <= a || low <= top) return null
  const W = 2 * width,
    H = 2 * height,
    x0 = Math.max(0, 2 * a - 20),
    y0 = Math.max(0, 2 * top - 20),
    w = Math.round((Math.min(W, 2 * b + 20) - x0) * grow),
    h = Math.round((Math.min(H, Math.round(2 * (top + 0.75 * (low - top))) + 20) - y0) * grow),
    g = new Float32Array(w * h),
    at = q => 0.3 * rgb[3 * q] + 0.59 * rgb[3 * q + 1] + 0.11 * rgb[3 * q + 2]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = Math.min(W - 2, Math.max(0, x0 + (x + 0.5) / grow - 0.5)),
        v = Math.min(H - 2, Math.max(0, y0 + (y + 0.5) / grow - 0.5)),
        i = u | 0,
        j = v | 0,
        s = u - i,
        t = v - j,
        q = j * W + i
      g[y * w + x] = (at(q) * (1 - s) + at(q + 1) * s) * (1 - t) + (at(q + W) * (1 - s) + at(q + W + 1) * s) * t
    }
  return {g, w, h, x0, y0}
}
// 몸 사진의 화소마다 그 자리에 보이는 몸 모형의 점. 없으면 NaN이다.
export function surface(pos, m, w, h) {
  const n = pos.length / 3,
    X = new Float32Array(3 * n),
    near = new Float32Array(w * h).fill(Infinity),
    at = new Float32Array(3 * w * h).fill(NaN)
  for (let i = 0; i < n; i++) {
    const [u, v, d] = shot(m, [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]], w, h)
    X[3 * i] = u
    X[3 * i + 1] = v
    X[3 * i + 2] = d
  }
  for (let a = 0; a < 3 * n; a += 9) {
    const [ax, ay, , bx, by, , cx, cy] = X.subarray(a, a + 9),
      D = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (!D) continue
    const y1 = Math.min(h - 1, Math.max(ay, by, cy) - 0.5),
      x1 = Math.min(w - 1, Math.max(ax, bx, cx) - 0.5)
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); y <= y1; y++)
      for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)); x <= x1; x++) {
        const s = ((x + 0.5 - ax) * (cy - ay) - (y + 0.5 - ay) * (cx - ax)) / D,
          t = ((bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax)) / D
        if (s < 0 || t < 0 || s + t > 1) continue
        const d = (1 - s - t) * X[a + 2] + s * X[a + 5] + t * X[a + 8],
          q = y * w + x
        if (d >= near[q]) continue
        near[q] = d
        for (let k = 0; k < 3; k++) at[3 * q + k] = (1 - s - t) * pos[a + k] + s * pos[a + 3 + k] + t * pos[a + 6 + k]
      }
  }
  return at
}
const shot = (m, [x, y, z], w, h) => {
  const d = m[3] * x + m[7] * y + m[11] * z + m[15]
  return [w * (0.5 + (0.5 * (m[0] * x + m[4] * y + m[8] * z + m[12])) / d), h * (0.5 - (0.5 * (m[1] * x + m[5] * y + m[9] * z + m[13])) / d), d]
}
// 뒤쪽 사진 두 장에서 짝지은 점의 입체 자리. 두 사진 모두에서 2.5화소 안에 다시 놓여야 믿는다.
function meet(A, B, p, q) {
  const u = unit(ray(A, ...p)),
    v = unit(ray(B, ...q)),
    d = less(B.c, A.c),
    c = dot(u, v),
    D = 1 - c * c
  if (D < 0.005) return null
  const s = (dot(d, u) - c * dot(d, v)) / D,
    t = (c * dot(d, u) - dot(d, v)) / D
  if (s <= 0 || t <= 0) return null
  const X = [0, 1, 2].map(k => (A.c[k] + s * u[k] + B.c[k] + t * v[k]) / 2),
    off = (C, [x, y]) => {
      const r = proj(C, X)
      return Math.hypot(r[0] - x, r[1] - y)
    }
  return off(A, p) < 2.5 && off(B, q) < 2.5 ? X : null
}
// p: 회전 셋, 자리 셋, 크기의 로그
const place = (p, R, X) => {
  const s = Math.exp(p[6]),
    v = app(R, X)
  return [s * v[0] + p[3], s * v[1] + p[4], s * v[2] + p[5]]
}
// 세 점씩 짝지어 크기와 자리를 구한다.
function three(a, b) {
  const base = ([p, q, r]) => {
      const u = less(q, p),
        v = less(r, p),
        n = cross(u, v),
        x = unit(u),
        z = unit(n),
        y = cross(z, x)
      return {F: [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], long: Math.hypot(...u) + Math.hypot(...v) + Math.hypot(...less(r, q)), area: Math.hypot(...n)}
    },
    A = base(a),
    B = base(b)
  if (A.area < 1e-3 * A.long ** 2 || B.area < 1e-3 * B.long ** 2) return null
  const R = mul(B.F, tr(A.F)),
    s = B.long / A.long,
    c = app(R, a[0])
  return [...logR(R), ...b[0].map((t, k) => t - s * c[k]), Math.log(s)]
}

// links: 뒤쪽 사진끼리의 짝, pairs: [뒤쪽 번호, 몸 사진, 뒤 x, y, 몸 x, y, 헷갈림]. 몸 사진의 자리는 윤곽의 두 배 크기에서 잰다.
// shots: {slot: {matrix, at}}. 맞는 점의 수와 함께 가장 잘 맞는 자리를 돌려준다.
export function align({C, links, pairs, shots, width, height}) {
  const W = 2 * width,
    H = 2 * height,
    solid = new Map(),
    name = (i, x, y) => i + ':' + x.toFixed(1) + ',' + y.toFixed(1)
  for (const {a, b, m} of links)
    for (const [x, y, u, v, r] of m) {
      if (r > 0.88) continue
      const X = meet(C[a], C[b], [x, y], [u, v])
      if (!X) continue
      solid.set(name(a, x, y), X)
      solid.set(name(b, u, v), X)
    }
  const list = []
  for (const [i, s, x, y, u, v, r] of pairs) {
    const X = solid.get(name(i, x, y))
    if (!X || r > 0.9) continue
    const o = 3 * ((v >> 1) * width + (u >> 1)),
      {at, matrix} = shots[s]
    list.push({i, s, m: matrix, u, v, r, X, Y: at[o] === at[o] ? [at[o], at[o + 1], at[o + 2]] : null})
  }
  const off = (p, R, q) => {
      const [x, y, d] = shot(q.m, place(p, R, q.X), W, H)
      return d > 0 ? [x - q.u, y - q.v] : [1e4, 1e4]
    },
    sure = list.filter(q => q.Y && q.r < 0.85)
  const none = {good: 0, near: 0, all: list.length, photos: 0}
  if (sure.length < 6) return none
  const next = rng(5)
  let most = 0,
    p
  for (let t = 0; t < 20000; t++) {
    const l = [0, 0, 0].map(() => sure[(next() * sure.length) | 0])
    if (l[0] === l[1] || l[1] === l[2] || l[0] === l[2]) continue
    const z = three(
      l.map(q => q.X),
      l.map(q => q.Y)
    )
    if (!z || !z.every(Number.isFinite)) continue
    const R = exp(z.slice(0, 3))
    let n = 0
    for (const q of sure) n += Math.max(0, 1 - Math.hypot(...off(z, R, q)) / 25)
    if (n > most) {
      most = n
      p = z
    }
  }
  if (!p) return none
  // 멀리 벗어난 짝은 무게를 줄이며 모든 짝으로 다시 푼다.
  for (const near of [20, 12, 7, 4, 3, 3])
    for (let t = 0; t < 8; t++) {
      const A = new Float64Array(49),
        g = new Float64Array(7),
        R = exp(p.slice(0, 3)),
        bent = p.map((_, j) => {
          const z = p.slice()
          z[j] += 1e-5
          return [z, exp(z.slice(0, 3))]
        })
      for (const q of list) {
        const e = off(p, R, q),
          J = bent.map(([z, Z]) => off(z, Z, q).map((v, k) => (v - e[k]) / 1e-5)),
          w = 1 / (1 + (e[0] ** 2 + e[1] ** 2) / near ** 2) ** 2
        for (let a = 0; a < 7; a++) {
          g[a] -= w * (J[a][0] * e[0] + J[a][1] * e[1])
          for (let b = 0; b < 7; b++) A[7 * a + b] += w * (J[a][0] * J[b][0] + J[a][1] * J[b][1])
        }
      }
      const d = solve(A, g, 7)
      p = p.map((v, k) => v + d[k])
    }
  const R = exp(p.slice(0, 3)),
    miss = list.map(q => Math.hypot(...off(p, R, q))),
    hits = list.filter((_, k) => miss[k] < 4)
  return {p, good: hits.length, near: miss.filter(v => v < 15).length, all: list.length, photos: new Set(hits.map(q => q.i)).size}
}
// 찾은 자리의 카메라를 몸 사진과 같은 꼴(행렬과 눈의 자리)로 바꾼다.
export function cameras(C, p) {
  const R0 = exp(p.slice(0, 3))
  return C.map(({R: own, c, f}) => {
    const eye = place(p, R0, c),
      R = mul(own, tr(R0)),
      t = app(R, eye).map(v => -v),
      a = f / CX,
      b = -f / CY,
      m = []
    for (let i = 0; i < 3; i++) m.push(a * R[i], b * R[3 + i], 0, R[6 + i])
    m.push(a * t[0], b * t[1], 0, t[2])
    return {matrix: m, eye}
  })
}
