// 촬영 안내의 각도만 알고, 사진을 네 면(뒤·위·좌·우)에서 똑바로 본 모습으로 편 뒤 특징을 찾아 잇는다.
import {look} from './math.js'
function gauss(a, w, h, s) {
  const r = Math.ceil(3 * s),
    k = []
  let z = 0
  for (let i = -r; i <= r; i++) {
    k.push(Math.exp((-i * i) / 2 / s / s))
    z += k[i + r]
  }
  const t = new Float32Array(w * h),
    o = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0
      for (let i = -r; i <= r; i++) {
        const X = x + i < 0 ? 0 : x + i >= w ? w - 1 : x + i
        v += k[i + r] * a[y * w + X]
      }
      t[y * w + x] = v / z
    }
  for (let y = 0; y < h; y++)
    for (let i = -r; i <= r; i++) {
      const Y = y + i < 0 ? 0 : y + i >= h ? h - 1 : y + i,
        q = k[i + r] / z
      for (let x = 0; x < w; x++) o[y * w + x] += q * t[Y * w + x]
    }
  return o
}
export const NR = [
  [0, 0, 1],
  [0, 0.68, 0.73],
  [-0.77, 0, 0.64],
  [0.77, 0, 0.64]
]
// 면의 가로축과 세로축(아래쪽)이 사진에서 움직이는 방향
export function aff(R, n) {
  const l = Math.hypot(n[0], n[2]),
    u = [n[2] / l, 0, -n[0] / l],
    v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]].map(t => -t),
    d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    X = R.slice(0, 3),
    Y = R.slice(3, 6)
  return [d(X, u), d(X, v), d(Y, u), d(Y, v)]
}
const Z = 0.85
// turn을 주면 안내한 각도 대신 그 방향에서 찍은 사진으로 본다.
function sift(src, i, n, least = 0.7, turn) {
  const R = turn ?? look(i).R,
    nn = NR[n],
    f = -(nn[0] * R[6] + nn[1] * R[7] + nn[2] * R[8])
  if (f < 0.42) return []
  const A = aff(R, nn).map(t => t / Z),
    sw = src.w,
    sh = src.h
  const det0 = A[0] * A[3] - A[1] * A[2],
    inv = [A[3] / det0, -A[1] / det0, -A[2] / det0, A[0] / det0],
    cs = [
      [0, 0],
      [sw, 0],
      [0, sh],
      [sw, sh]
    ].map(([x, y]) => [inv[0] * (x - sw / 2) + inv[1] * (y - sh / 2), inv[2] * (x - sw / 2) + inv[3] * (y - sh / 2)])
  let w = Math.min(2400, Math.ceil(2 * Math.max(...cs.map(c => Math.abs(c[0]))))),
    h = Math.min(2600, Math.ceil(2 * Math.max(...cs.map(c => Math.abs(c[1])))))
  const W0 = w,
    H0 = h
  const back = (x, y) => {
      x -= W0 / 2
      y -= H0 / 2
      return [A[0] * x + A[1] * y + sw / 2, A[2] * x + A[3] * y + sh / 2]
    },
    inn = (x, y, m = 0) => x >= m && y >= m && x < sw - 1 - m && y < sh - 1 - m
  let g = new Float32Array(w * h).fill(128)
  const B = gauss(src.g, sw, sh, 0.8)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [X, Y] = back(x, y)
      if (!inn(X, Y)) continue
      const a = X | 0,
        b = Y | 0,
        p = X - a,
        q = Y - b,
        k = b * sw + a
      g[y * w + x] = (B[k] * (1 - p) + B[k + 1] * p) * (1 - q) + (B[k + sw] * (1 - p) + B[k + sw + 1] * p) * q
    }
  let fz = 1
  const out = [],
    S = 3
  g = gauss(g, w, h, 1.2)
  for (let oct = 0; oct < 5; oct++) {
    const L = [g]
    for (let s = 1; s < S + 3; s++) {
      const a = 1.6 * 2 ** ((s - 1) / S),
        b = 1.6 * 2 ** (s / S)
      L.push(gauss(L[s - 1], w, h, Math.sqrt(b * b - a * a)))
    }
    const D = L.slice(1).map((l, s) => l.map((v, q) => v - L[s][q]))
    for (let s = 1; s <= S; s++)
      for (let y = 10; y < h - 10; y++)
        for (let x = 10; x < w - 10; x++) {
          const q = y * w + x,
            v = D[s][q]
          if (Math.abs(v) < least) continue
          let ok = 1
          for (let t = -1; t <= 1 && ok; t++)
            for (let n = -1; n <= 1 && ok; n++)
              for (let m = -1; m <= 1; m++) {
                if (!t && !n && !m) continue
                const u = D[s + t][q + n * w + m]
                if (v > 0 ? u >= v : u <= v) {
                  ok = 0
                  break
                }
              }
          if (!ok) continue
          const d = D[s],
            xx = d[q + 1] + d[q - 1] - 2 * v,
            yy = d[q + w] + d[q - w] - 2 * v,
            xy = (d[q + w + 1] - d[q + w - 1] - d[q - w + 1] + d[q - w - 1]) / 4,
            det = xx * yy - xy * xy,
            tr = xx + yy
          if (det <= 0 || (tr * tr) / det > 14) continue
          const gx = (d[q + 1] - d[q - 1]) / 2,
            gy = (d[q + w] - d[q - w]) / 2,
            ox = -(yy * gx - xy * gy) / det,
            oy = -(xx * gy - xy * gx) / det
          if (Math.abs(ox) > 0.8 || Math.abs(oy) > 0.8) continue
          const sg = 1.6 * 2 ** (s / S),
            I = L[s],
            [px, py] = back((x + ox + 0.5) * fz, (y + oy + 0.5) * fz),
            bin = 3 * sg,
            rad = Math.round(bin * 3.5)
          if (!inn(px, py, sg * fz * 3)) continue
          const de = new Float32Array(128)
          for (let n = -rad; n <= rad; n++)
            for (let m = -rad; m <= rad; m++) {
              const u = m / bin + 1.5,
                t = n / bin + 1.5
              if (u <= -1 || t <= -1 || u >= 4 || t >= 4) continue
              const X = x + m,
                Y = y + n
              if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue
              const p = Y * w + X,
                a = I[p + 1] - I[p - 1],
                e = I[p + w] - I[p - w],
                mag = Math.hypot(a, e) * Math.exp(-((u - 1.5) ** 2 + (t - 1.5) ** 2) / 8),
                o = ((Math.atan2(e, a) / Math.PI / 2) * 8 + 16) % 8,
                U = Math.floor(u),
                T = Math.floor(t),
                O = o | 0
              for (let A = 0; A < 2; A++)
                for (let B = 0; B < 2; B++)
                  for (let C = 0; C < 2; C++) {
                    const i1 = U + A,
                      j1 = T + B
                    if (i1 < 0 || j1 < 0 || i1 > 3 || j1 > 3) continue
                    de[(j1 * 4 + i1) * 8 + ((O + C) % 8)] += mag * (A ? u - U : 1 - u + U) * (B ? t - T : 1 - t + T) * (C ? o - O : 1 - o + O)
                  }
            }
          let z = Math.hypot(...de) || 1
          for (let e = 0; e < 128; e++) de[e] = Math.min(0.2, de[e] / z)
          z = Math.hypot(...de)
          for (let e = 0; e < 128; e++) de[e] = Math.sqrt(de[e] / z)
          out.push({x: px, y: py, s: sg * fz * Z, d: de})
        }
    const W = w >> 1,
      H = h >> 1,
      n = new Float32Array(W * H)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) n[y * W + x] = L[S][2 * y * w + 2 * x]
    g = n
    w = W
    h = H
    fz *= 2
  }
  return out
}
function match(A, B) {
  const best = (a, b) =>
    a.map(p => {
      let m = 1e9,
        n = 1e9,
        at = -1
      for (let j = 0; j < b.length; j++) {
        const q = b[j]
        if (q.s > 2.1 * p.s || q.s < p.s / 2.1) continue
        let s = 0
        for (let k = 0; k < 128; k++) {
          const e = p.d[k] - q.d[k]
          s += e * e
          if ((k & 15) === 15 && s > n) break
        }
        if (s < m) {
          if (at >= 0 && Math.hypot(b[at].x - q.x, b[at].y - q.y) > 6) n = m
          m = s
          at = j
        } else if (s < n && Math.hypot(b[at].x - q.x, b[at].y - q.y) > 6) n = s
      }
      return [at, Math.sqrt(m / n)]
    })
  const x = best(A, B),
    y = best(B, A),
    o = []
  x.forEach(([j, r], i) => {
    if (j >= 0 && r < 0.9 && y[j][0] === i) o.push([A[i].x, A[i].y, B[j].x, B[j].y, Math.max(r, y[j][1]), A[i].s, B[j].s].map(t => +t.toFixed(3)))
  })
  return o
}
export {sift, match}
