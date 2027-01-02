// 머리 둘레를 잘라 낸 작은 사진끼리 견주어 화소마다 깊이를 잰다.
import {app, CX, CY} from './math.js'
const REG = 4
export const W = 560,
  N = W * W,
  cl = (x, a, b) => (x < a ? a : x > b ? b : x),
  dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2]
// head는 머리를 촘촘히, wide는 목과 어깨까지 넓게 잰다.
const frames = {
  head: {D: 280, ST: 0.51 / 280, mid: [0.023, -0.045, -0.13], size: 0.5, front: 0.21, G: 296, RR: 0.255, lift: -0.045, reach: 0.15},
  wide: {D: 384, ST: 0.72 / 384, mid: [0.023, -0.12, -0.12], size: 0.74, front: 0.36, G: 300, RR: 0.37, lift: 0, reach: 0.28}
}
export let D, ST, mid, size, front, G, RR, lift, reach
// 계산 하나는 처음부터 끝까지 한 범위만 쓰므로 시작할 때 한 번 고른다.
export function scope(name) {
  ;({D, ST, mid, size, front, G, RR, lift, reach} = frames[name])
}
// 머리 둘레를 잘라 낸 작은 사진의 카메라
export function crop(C) {
  const v = app(
      C.R,
      mid.map((t, k) => t - C.c[k])
    ),
    z = v[2],
    u = CX + (C.f * v[0]) / z,
    w = CY + (C.f * v[1]) / z,
    px = (C.f * size) / z,
    s = W / px
  return {R: C.R, c: C.c, f: C.f * s, cx: W / 2 + (CX - u) * s, cy: W / 2 + (CY - w) * s, z0: z - front, x0: u - px / 2, y0: w - px / 2, s}
}
export const world = (c, i, j, d) => {
  const v = [((i + 0.5 - c.cx) / c.f) * d, ((j + 0.5 - c.cy) / c.f) * d, d],
    R = c.R
  return [0, 1, 2].map(k => c.c[k] + R[k] * v[0] + R[3 + k] * v[1] + R[6 + k] * v[2])
}
export const proj = (c, X) => {
  const v = app(
    c.R,
    X.map((t, k) => t - c.c[k])
  )
  return [c.cx + (c.f * v[0]) / v[2] - 0.5, c.cy + (c.f * v[1]) / v[2] - 0.5, v[2]]
}
export function cut(img, w, h, c, ch = 1) {
  const o = new Float32Array(N * ch),
    n = Math.max(1, Math.round(1 / c.s))
  for (let j = 0; j < W; j++)
    for (let i = 0; i < W; i++)
      for (let q = 0; q < ch; q++) {
        let s = 0
        for (let a = 0; a < n; a++)
          for (let b = 0; b < n; b++) {
            const x = cl(c.x0 + (i + (a + 0.5) / n) / c.s - 0.5, 0, w - 1.01),
              y = cl(c.y0 + (j + (b + 0.5) / n) / c.s - 0.5, 0, h - 1.01),
              X = x | 0,
              Y = y | 0,
              f = x - X,
              g = y - Y,
              I = (X, Y) => img[ch * (Y * w + X) + q]
            s += (I(X, Y) * (1 - f) + I(X + 1, Y) * f) * (1 - g) + (I(X, Y + 1) * (1 - f) + I(X + 1, Y + 1) * f) * g
          }
        o[ch * (j * W + i) + q] = s / n / n
      }
  return o
}
function boxsum(a, r, out, t) {
  for (let j = 0; j < W; j++) {
    let s = 0
    for (let i = 0; i < r; i++) s += a[j * W + i]
    for (let i = 0; i < W; i++) {
      if (i + r < W) s += a[j * W + i + r]
      if (i - r - 1 >= 0) s -= a[j * W + i - r - 1]
      t[j * W + i] = s
    }
  }
  for (let i = 0; i < W; i++) {
    let s = 0
    for (let j = 0; j < r; j++) s += t[j * W + i]
    for (let j = 0; j < W; j++) {
      if (j + r < W) s += t[(j + r) * W + i]
      if (j - r - 1 >= 0) s -= t[(j - r - 1) * W + i]
      out[j * W + i] = s
    }
  }
  return out
}
function depth(v, I, near, r, P2) {
  const A = (2 * r + 1) ** 2,
    tmp = new Float32Array(N),
    s1 = boxsum(I, r, new Float32Array(N), tmp),
    s2 = boxsum(
      I.map(x => x * x),
      r,
      new Float32Array(N),
      tmp
    ),
    cost = new Uint16Array(N * D),
    J = new Float32Array(N),
    T = new Float32Array(N),
    a = new Float32Array(N),
    b = new Float32Array(N),
    c = new Float32Array(N),
    S = near.map(() => new Float32Array(N)),
    keep = Math.max(1, Math.ceil(near.length / 2)),
    t = new Float64Array(near.length)
  for (let k = 0; k < D; k++) {
    const d = v.z0 + k * ST
    near.forEach(({c: C, g}, n) => {
      const P = (i, j) => {
          const [x, y, w] = proj(C, world(v, i, j, d))
          return [x * w, y * w, w]
        },
        o = P(0, 0),
        ex = P(1, 0).map((x, t) => x - o[t]),
        ey = P(0, 1).map((x, t) => x - o[t])
      for (let j = 0, q = 0; j < W; j++)
        for (let i = 0; i < W; i++, q++) {
          const w = o[2] + i * ex[2] + j * ey[2],
            x = (o[0] + i * ex[0] + j * ey[0]) / w,
            y = (o[1] + i * ex[1] + j * ey[1]) / w,
            X = x | 0,
            Y = y | 0
          if (x < 0 || y < 0 || X >= W - 1 || Y >= W - 1) {
            J[q] = 0
            continue
          }
          const e = Y * W + X,
            f = x - X,
            h = y - Y
          J[q] = (g[e] * (1 - f) + g[e + 1] * f) * (1 - h) + (g[e + W] * (1 - f) + g[e + W + 1] * f) * h
        }
      boxsum(J, r, a, tmp)
      for (let q = 0; q < N; q++) T[q] = J[q] * J[q]
      boxsum(T, r, b, tmp)
      for (let q = 0; q < N; q++) T[q] = J[q] * I[q]
      boxsum(T, r, c, tmp)
      const O = S[n]
      for (let q = 0; q < N; q++)
        O[q] = (c[q] - (s1[q] * a[q]) / A) / Math.sqrt((s2[q] - (s1[q] * s1[q]) / A + REG * A) * (Math.max(0, b[q] - (a[q] * a[q]) / A) + REG * A))
    })
    for (let q = 0; q < N; q++) {
      for (let n = 0; n < t.length; n++) t[n] = S[n][q]
      t.sort()
      let s = 0
      for (let n = 0; n < keep; n++) s += t[t.length - 1 - n]
      cost[q * D + k] = (1 - s / keep) * 2e4 + 0.5
    }
  }
  const sum = new Uint16Array(N * D),
    prev = new Float32Array(D),
    line = new Float32Array(D)
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ])
    for (let s = 0; s < W; s++) {
      let last = -1
      for (let t = 0; t < W; t++) {
        const i = dx ? (dx > 0 ? t : W - 1 - t) : s,
          j = dy ? (dy > 0 ? t : W - 1 - t) : s,
          q = j * W + i
        let m = 1e9
        if (last >= 0) for (let k = 0; k < D; k++) if (prev[k] < m) m = prev[k]
        const p2 = last >= 0 ? cl(P2 * (1.2 - Math.abs(I[q] - I[last]) / 40), 0.25, P2) : 0
        for (let k = 0; k < D; k++) {
          const e = last < 0 ? 0 : Math.min(prev[k], (k ? prev[k - 1] : 99) + 0.04, (k < D - 1 ? prev[k + 1] : 99) + 0.04, m + p2) - m
          line[k] = cost[q * D + k] * 5e-5 + e
          sum[q * D + k] += line[k] * 5e3 + 0.5
        }
        prev.set(line)
        last = q
      }
    }
  const dep = new Float32Array(N),
    conf = new Float32Array(N)
  for (let q = 0; q < N; q++) {
    let m = 1e9,
      at = 0
    for (let k = 0; k < D; k++)
      if (sum[q * D + k] < m) {
        m = sum[q * D + k]
        at = k
      }
    let f = 0
    if (at > 0 && at < D - 1) {
      const l = sum[q * D + at - 1],
        h = sum[q * D + at + 1]
      f = cl((l - h) / (2 * (l + h - 2 * m) || 1), -0.5, 0.5)
    }
    dep[q] = at < 2 || at > D - 3 ? 0 : v.z0 + (at + f) * ST
    conf[q] = 1 - cost[q * D + at] * 5e-5
  }
  return {dep, conf}
}
export {depth}
// 가까운 방향에서 찍은 사진부터
export function neighbours(C) {
  const dir = C.map(c => {
      const v = c.c.map((t, k) => t - mid[k]),
        n = Math.hypot(...v)
      return v.map(t => t / n)
    }),
    use = C.map((_, i) => i)
  return use.map(i =>
    use
      .filter(k => k !== i)
      .map(k => [dot(dir[i], dir[k]), k])
      .filter(x => x[0] > 0.7 && x[0] < 0.995)
      .sort((a, b) => b[0] - a[0])
      .slice(0, 5)
      .map(x => x[1])
  )
}
// 다른 사진의 깊이와 맞는 화소만 남긴다. 값은 맞는 사진의 수다.
export function agree(cams, near, out) {
  return out.map(({dep, conf}, i) => {
    const ok = new Float32Array(N)
    for (let j = 0, q = 0; j < W; j++)
      for (let x = 0; x < W; x++, q++) {
        if (!dep[q] || conf[q] < 0.35) continue
        const X = world(cams[i], x, j, dep[q])
        let a = 0
        for (const k of near[i]) {
          const [u, v, z] = proj(cams[k], X),
            U = Math.round(u),
            V = Math.round(v)
          if (U >= 0 && V >= 0 && U < W && V < W && Math.abs(out[k].dep[V * W + U] - z) < 0.006) a++
        }
        ok[q] = a
      }
    return ok
  })
}
