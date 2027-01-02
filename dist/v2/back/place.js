// 사람이 점을 찍지 않고 뒤쪽 사진으로 만든 머리를 몸에 맞춘다. 아는 것은 몸 사진의 카메라뿐이다.
// 1) 여러 크기·자리·방향에서 머리를 작은 몸 사진에 비춰 보고 2) 좋은 것만 다듬은 뒤 3) 작은 조각의 어긋남을 재서 맞춘다.
import {app, solve, exp, mul, logR, rng} from './math.js'
const OFF = [0, -0.045, -0.1],
  HID = 0.004,
  CORE = [0.023, -0.045, -0.13]
// 머리 좌표를 몸 좌표로. 값 일곱 개는 회전 셋, 자리 셋, 크기의 로그다.
export const put = (p, X) => {
  const v = app(
      exp(p.slice(0, 3)),
      X.map((t, k) => t - OFF[k])
    ),
    s = Math.exp(p[6])
  return v.map((t, k) => p[3 + k] + s * t)
}
// 몸 사진의 화소마다 몸 모형의 어느 부위가 보이는지(1 머리, 2 가슴, 3 그 밖, 0 배경)와, 머리가 아닌 면까지의 거리를 그린다.
export function visible(P, L, keys, m, W, H) {
  const out = new Uint8Array(W * H),
    cls = keys.map(n => (n === 'head' ? 1 : n === 'chest' ? 2 : 3)),
    z = new Float32Array(W * H).fill(1e9),
    deep = new Float32Array(W * H).fill(1e9)
  for (let f = 0; f < L.length; f++) {
    const q = [0, 3, 6].map(o => {
        const [a, b, c] = [P[9 * f + o], P[9 * f + o + 1], P[9 * f + o + 2]],
          w = m[3] * a + m[7] * b + m[11] * c + m[15]
        return [W * (0.5 + (0.5 * (m[0] * a + m[4] * b + m[8] * c + m[12])) / w), H * (0.5 - (0.5 * (m[1] * a + m[5] * b + m[9] * c + m[13])) / w), w]
      }),
      [a, b, c] = q,
      D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (Math.abs(D) < 1e-9) continue
    for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)); y <= Math.min(H - 1, Math.max(a[1], b[1], c[1]) - 0.5); y++)
      for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)); x <= Math.min(W - 1, Math.max(a[0], b[0], c[0]) - 0.5); x++) {
        const u = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (y + 0.5 - a[1]) * (c[0] - a[0])) / D,
          t = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (b[1] - a[1]) * (x + 0.5 - a[0])) / D
        if (u < 0 || t < 0 || u + t > 1) continue
        const d = a[2] + u * (b[2] - a[2]) + t * (c[2] - a[2]),
          o = y * W + x
        if (d < z[o]) {
          z[o] = d
          out[o] = cls[L[f]]
        }
        if (cls[L[f]] !== 1 && d < deep[o]) deep[o] = d
      }
  }
  return {own: out, deep, front: z}
}
// 두 자리가 얼마나 다른지: 머리 점들이 옮겨 간 거리의 가운데값을 키의 백분율로
export function far(P, a, b, h) {
  const d = []
  for (let i = 0; i < P.length; i += 1497) {
    const X = [P[i], P[i + 1], P[i + 2]],
      u = put(a, X),
      v = put(b, X)
    d.push(Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]))
  }
  d.sort((x, y) => x - y)
  return (100 * d[d.length >> 1]) / h
}

// 밝기가 달라도 같은 색으로 묶는다. 흰색·회색·검정과 열두 가지 색상
const kind = (r, g, b) => {
  const v = Math.max(r, g, b),
    d = v - Math.min(r, g, b)
  if (v < 60) return 0
  if (d < 0.27 * v) return v < 140 ? 1 : 2
  const h = v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4
  return 3 + (Math.round(2 * h) % 12)
}
// mesh는 머리, views는 몸 사진의 카메라와 {rgb,width,height,mask,own}(윤곽은 사진의 절반 크기), head는 몸 모형의 머리 면이다.
export function seat({mesh: {P, I, C: COL}, views: list, head, pin, lo, hi}) {
  const V = new Map(list.map(v => [v.slot, v])),
    n = P.length / 3
  const NM = new Float32Array(3 * n)
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [3 * I[t], 3 * I[t + 1], 3 * I[t + 2]],
      u = [0, 1, 2].map(k => P[b + k] - P[a + k]),
      v = [0, 1, 2].map(k => P[c + k] - P[a + k]),
      w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) NM[i + k] += w[k]
  }
  // 머리 한가운데 둘레에서 본 색만 머리의 색으로 친다. 몸 모형은 등의 판이나 날개까지 머리로 나눌 때가 있다.
  const tint = new Float64Array(15)
  for (let i = 0; i < n; i++)
    if (COL[4 * i + 3] && Math.hypot(P[3 * i] - CORE[0], P[3 * i + 1] - CORE[1], P[3 * i + 2] - CORE[2]) < 0.13)
      tint[kind(...COL.subarray(4 * i, 4 * i + 3))]++
  const most = Math.max(...tint),
    ours = tint.map(v => (v > 0.04 * most ? 1 : 0))
  const ALL = []
  for (let i = 0; i < n; i++) if (COL[4 * i + 3] && ours[kind(...COL.subarray(4 * i, 4 * i + 3))]) ALL.push(i)
  const srt = k => ALL.map(i => P[3 * i + k]).sort((a, b) => a - b),
    q5 = [0, 1, 2].map(k => {
      const r = srt(k)
      return [r[(r.length * 0.02) | 0], r[r.length >> 1], r[(r.length * 0.98) | 0]]
    }),
    MID = q5.map(v => v[1]),
    TOP = q5[1][2],
    WIDE = q5[0][2] - q5[0][0]
  // 몸 사진을 1/den 크기로 줄여 밝기와 초록 정도를 잰다
  function pyr(s, den) {
    const {rgb: d, width: w, height: h, mask, own, deep} = V.get(s),
      W = (w / den) | 0,
      H = (h / den) | 0,
      mw = w >> 1,
      mh = h >> 1
    const L = new Float32Array(W * H),
      G = new Float32Array(W * H),
      M = new Uint8Array(W * H),
      O = new Uint8Array(W * H),
      D = new Float32Array(W * H)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let r = 0,
          g = 0,
          b = 0
        for (let j = 0; j < den; j++)
          for (let i = 0; i < den; i++) {
            const q = 3 * ((y * den + j) * w + x * den + i)
            r += d[q]
            g += d[q + 1]
            b += d[q + 2]
          }
        const z = den * den,
          o = ((((y + 0.5) * mh) / H) | 0) * mw + ((((x + 0.5) * mw) / W) | 0)
        r /= z
        g /= z
        b /= z
        L[y * W + x] = 0.3 * r + 0.59 * g + 0.11 * b
        G[y * W + x] = g - (r + b) / 2
        M[y * W + x] = mask[o] ? 1 : 0
        O[y * W + x] = own[o] === 1 && M[y * W + x] && !ours[kind(r, g, b)] ? 4 : own[o]
        D[y * W + x] = deep[o] - HID
      }
    let hn = 0,
      odd = 0
    for (const o of O) {
      if (o === 1) hn++
      if (o === 4) odd++
    }
    return {L, G, M, O, D, hn, odd: odd / (hn + odd + 1), W, H}
  }
  const cam = s => V.get(s).matrix
  const YL = new Float32Array(n),
    YG = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const [r, g, b] = COL.subarray(4 * i, 4 * i + 3)
    YL[i] = 0.3 * r + 0.59 * g + 0.11 * b
    YG[i] = g - (r + b) / 2
  }
  // 머리 점들을 사진 s에 그린다. z버퍼에는 점의 번호를 남긴다
  function draw(p, s, im, pts, z, id) {
    const R = exp(p.slice(0, 3)),
      k = Math.exp(p[6]),
      m = cam(s),
      {W, H} = im,
      T = [0, 1, 2].map(i => p[3 + i] - k * (R[3 * i] * OFF[0] + R[3 * i + 1] * OFF[1] + R[3 * i + 2] * OFF[2])),
      A = [0, 1, 3].map(r => {
        const a = [m[r], m[4 + r], m[8 + r], m[12 + r]]
        return [0, 1, 2].map(j => k * (a[0] * R[j] + a[1] * R[3 + j] + a[2] * R[6 + j])).concat(a[0] * T[0] + a[1] * T[1] + a[2] * T[2] + a[3])
      }),
      e = V.get(s).eye.map((v, i) => (v - T[i]) / k),
      E = [0, 1, 2].map(j => R[j] * e[0] + R[3 + j] * e[1] + R[6 + j] * e[2]),
      hit = []
    z.fill(1e9)
    for (const i of pts) {
      const x = P[3 * i],
        y = P[3 * i + 1],
        c = P[3 * i + 2]
      if ((E[0] - x) * NM[3 * i] + (E[1] - y) * NM[3 * i + 1] + (E[2] - c) * NM[3 * i + 2] <= 0) continue
      const w = A[2][0] * x + A[2][1] * y + A[2][2] * c + A[2][3],
        u = (W * (0.5 + (0.5 * (A[0][0] * x + A[0][1] * y + A[0][2] * c + A[0][3])) / w)) | 0,
        v = (H * (0.5 - (0.5 * (A[1][0] * x + A[1][1] * y + A[1][2] * c + A[1][3])) / w)) | 0
      if (u < 0 || v < 0 || u >= W || v >= H) continue
      const q = v * W + u
      if (z[q] > 1e8) hit.push(q)
      if (w < z[q]) {
        z[q] = w
        id[q] = i
      }
    }
    return hit
  }
  // 몸 모형보다 뒤에 놓인 곳은 가려져 보이지 않는다. 등의 판이나 날개가 머리를 가리는 로봇이 있다.
  function corr(im, hit, id, z) {
    let a = 0,
      b = 0,
      aa = 0,
      bb = 0,
      ab = 0,
      g = 0,
      h = 0,
      gg = 0,
      hh = 0,
      gh = 0,
      N = 0,
      miss = 0
    let cov = 0,
      see = 0
    for (const q of hit) {
      if (z[q] > im.D[q]) continue
      if (!im.M[q]) {
        miss++
        see++
        continue
      }
      if (im.O[q] === 4) {
        miss += 0.3
        see += 0.3
        continue
      }
      see++
      if (im.O[q] === 1) cov++
      const i = id[q],
        x = im.L[q],
        y = YL[i],
        u = im.G[q],
        v = YG[i]
      a += x
      b += y
      aa += x * x
      bb += y * y
      ab += x * y
      g += u
      h += v
      gg += u * u
      hh += v * v
      gh += u * v
      N++
    }
    if (N < 60) return [-1, N]
    const sx = aa - (a * a) / N + gg - (g * g) / N,
      sy = bb - (b * b) / N + hh - (h * h) / N,
      c = ab - (a * b) / N + gh - (g * h) / N
    // 몸 모형의 머리에 다른 부품이 많이 섞인 로봇은 무늬보다 머리 색 부분과 겹친 넓이를 본다.
    const like = c / Math.sqrt(sx * sy + 1),
      same = cov / (hit.length + im.hn - cov + 1)
    return [like * (1 - im.odd) - (1.5 * miss) / see + ((COV + 0.5 * im.odd) * cov) / (im.hn + 1) + 2 * im.odd * same, N]
  }
  function total(p, IM, pts, B) {
    {
      const R = exp(p.slice(0, 3)),
        c = Math.cos(yaw0),
        y = (c * (R[0] + R[8]) + R[4] - 1) / 2
      if (y < 0.93) return -9 + y
    }
    let t = 0,
      w = 0
    for (const [s, im] of IM) {
      const hit = draw(p, s, im, pts, B.z, B.id),
        [c, m] = corr(im, hit, B.id, B.z),
        k = Math.sqrt(Math.max(m, 60))
      t += k * c
      w += k
    }
    return t / w
  }
  // 머리 윗부분(뿔과 정수리)은 몸 모형에도 여덟 방향 윤곽으로 잘 잡혀 있다. 그 면까지의 거리를 함께 본다
  let ICP = 1
  const CEL = 0.008,
    HG = new Map(),
    hk = (x, y, z) => (Math.floor(x / CEL) + 300) * 1e6 + (Math.floor(y / CEL) + 300) * 1e3 + Math.floor(z / CEL) + 300
  for (let f = 0; f < head.length; f += 9) {
    const q = head.subarray(f, f + 9),
      l = Math.max(
        Math.hypot(q[3] - q[0], q[4] - q[1], q[5] - q[2]),
        Math.hypot(q[6] - q[0], q[7] - q[1], q[8] - q[2]),
        Math.hypot(q[6] - q[3], q[7] - q[4], q[8] - q[5])
      ),
      m = Math.min(40, Math.ceil(l / 0.0015))
    for (let a = 0; a <= m; a++)
      for (let b = 0; a + b <= m; b++) {
        const u = a / m,
          v = b / m,
          X = [0, 1, 2].map(k => q[k] * (1 - u - v) + q[3 + k] * u + q[6 + k] * v),
          k = hk(...X)
        HG.has(k) ? HG.get(k).push(X) : HG.set(k, [X])
      }
  }
  // 몸 모형의 머리에서, 보이는 사진마다 색이 머리와 다른 곳은 다른 부품이다. 절반 넘게 섞였을 때만 걷어 낸다.
  {
    const drop = new Set()
    let all = 0
    for (const [k, l] of HG) {
      let yes = 0,
        no = 0
      for (const X of l.filter((_, i) => i % Math.max(1, l.length >> 2) === 0))
        for (const {matrix: m, rgb, width, height, front} of V.values()) {
          const w = m[3] * X[0] + m[7] * X[1] + m[11] * X[2] + m[15],
            x = (width * (0.5 + (0.5 * (m[0] * X[0] + m[4] * X[1] + m[8] * X[2] + m[12])) / w)) | 0,
            y = (height * (0.5 - (0.5 * (m[1] * X[0] + m[5] * X[1] + m[9] * X[2] + m[13])) / w)) | 0
          if (x < 0 || y < 0 || x >= width || y >= height || w > front[(y >> 1) * (width >> 1) + (x >> 1)] + 0.004) continue
          const o = 3 * (y * width + x)
          ours[kind(rgb[o], rgb[o + 1], rgb[o + 2])] ? yes++ : no++
        }
      all++
      if (no >= yes) drop.add(k)
    }
    if (drop.size > 0.5 * all) for (const k of drop) HG.delete(k)
  }
  const YS = srt(1),
    yc = YS[(YS.length * 0.999) | 0] - (YS[(YS.length * 0.999) | 0] - MID[1]) * 0.62,
    TP = ALL.filter(i => P[3 * i + 1] > yc).filter((_, i, a) => i % Math.max(1, (a.length / 700) | 0) === 0)
  function pairs3(p, r) {
    const R = exp(p.slice(0, 3)),
      k = Math.exp(p[6]),
      n = Math.ceil(r / CEL),
      o = []
    for (const i of TP) {
      const a = P[3 * i] - OFF[0],
        b = P[3 * i + 1] - OFF[1],
        c = P[3 * i + 2] - OFF[2],
        q = [0, 1, 2].map(e => p[3 + e] + k * (R[3 * e] * a + R[3 * e + 1] * b + R[3 * e + 2] * c))
      let d = r,
        at = null
      for (let x = -n; x <= n; x++)
        for (let y = -n; y <= n; y++)
          for (let z = -n; z <= n; z++)
            for (const X of HG.get(hk(q[0] + x * CEL, q[1] + y * CEL, q[2] + z * CEL)) ?? []) {
              const e = Math.hypot(X[0] - q[0], X[1] - q[1], X[2] - q[2])
              if (e < d) {
                d = e
                at = X
              }
            }
      if (at) o.push([i, at, d])
    }
    return o
  }
  // 몸 모형 머리까지의 거리를 미리 재어 둔 칸. 거리만 어림할 때 쓴다.
  const GAP = 0.003,
    FAR = 0.02,
    field = new Map(),
    gk = (x, y, z) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512
  const shell = () => {
    const seen = new Set(),
      n = Math.ceil(FAR / GAP),
      ball = []
    for (let x = -n; x <= n; x++)
      for (let y = -n; y <= n; y++)
        for (let z = -n; z <= n; z++) {
          const d = GAP * Math.hypot(x, y, z)
          if (d < FAR) ball.push([x, y, z, d])
        }
    for (const l of HG.values())
      for (const X of l) {
        const c = X.map(v => Math.round(v / GAP)),
          k = gk(...c)
        if (seen.has(k)) continue
        seen.add(k)
        for (const [x, y, z, d] of ball) {
          const q = gk(c[0] + x, c[1] + y, c[2] + z)
          if (!(field.get(q) <= d)) field.set(q, d)
        }
      }
  }
  const hug = p => {
    if (!field.size) shell()
    const R = exp(p.slice(0, 3)),
      k = Math.exp(p[6])
    let s = 0
    for (const i of TP) {
      const a = P[3 * i] - OFF[0],
        b = P[3 * i + 1] - OFF[1],
        c = P[3 * i + 2] - OFF[2],
        q = [0, 1, 2].map(e => Math.round((p[3 + e] + k * (R[3 * e] * a + R[3 * e + 1] * b + R[3 * e + 2] * c)) / GAP)),
        d = field.get(gk(...q)) ?? FAR
      s += 1 - (d / FAR) ** 2
    }
    return s / TP.length
  }
  const crown = (l, r) => l.reduce((a, v) => a + 1 - (v[2] / r) ** 2, 0) / TP.length
  const TH = 0.6,
    COV = 0.3
  const pick = (r, m) => {
    const o = []
    for (let k = 0; k < m; k++) o.push(ALL[(r() * ALL.length) | 0])
    return o
  }
  // 방향·크기·꼭대기 자리에서 7개 값을 만든다: c는 몸에서 머리 가운데가 놓일 자리
  const make = (yaw, pit, rol, c, ls) => {
    const w = logR(mul(mul(exp([pit, 0, 0]), exp([0, yaw, 0])), exp([0, 0, rol]))),
      v = app(
        exp(w),
        MID.map((t, k) => t - OFF[k])
      )
    return [...w, ...c.map((t, k) => t - Math.exp(ls) * v[k]), ls]
  }
  const yaw0 = Math.PI,
    near = [4, 5, 6].filter(s => V.has(s))
  // 조각마다 사진 속 어긋남을 재어 7개 값을 푼다
  const views = [3, 4, 5, 6, 7].filter(s => V.has(s))
  const flow = (p, den, rad, rr, IM) => {
    const M = []
    for (const [s, im] of IM) {
      const {W, H} = im,
        z = new Float32Array(W * H),
        id = new Int32Array(W * H),
        hit = draw(p, s, im, ALL, z, id)
      if (hit.length < 400) continue
      let x0 = W,
        x1 = 0,
        y0 = H,
        y1 = 0
      for (const q of hit) {
        const x = q % W,
          y = (q / W) | 0
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
      const st = Math.max(3, Math.round(Math.sqrt(((x1 - x0) * (y1 - y0)) / 900)))
      for (let y = Math.max(rr + rad, y0); y < Math.min(H - rr - rad, y1); y += st)
        for (let x = Math.max(rr + rad, x0); x < Math.min(W - rr - rad, x1); x += st) {
          const o = y * W + x
          if (z[o] > 1e8 || z[o] > im.D[o] || im.O[o] === 4 || !im.M[o]) continue
          const S = []
          let a = 0,
            g = 0
          for (let j = -rr; j <= rr; j++)
            for (let i = -rr; i <= rr; i++) {
              const q = o + j * W + i
              if (z[q] < 1e8 && z[q] < im.D[q] && im.O[q] !== 4 && Math.abs(z[q] - z[o]) < 0.05) {
                S.push([j * W + i, YL[id[q]], YG[id[q]]])
                a += S.at(-1)[1]
                g += S.at(-1)[2]
              }
            }
          const N = S.length
          if (N < (2 * rr + 1) ** 2 * 0.45) continue
          a /= N
          g /= N
          let vv = 0
          for (const t of S) {
            t[1] -= a
            t[2] -= g
            vv += t[1] ** 2 + t[2] ** 2
          }
          if (vv / N < 120) continue
          const val = (dx, dy) => {
            let b = 0,
              c = 0,
              bb = 0,
              ab = 0
            const e = o + dy * W + dx
            for (const [d, l, k] of S) {
              const u = im.L[e + d],
                v = im.G[e + d]
              b += u
              c += v
              bb += u * u + v * v
              ab += u * l + v * k
            }
            return ab / Math.sqrt(vv * (bb - (b * b + c * c) / N) + 1)
          }
          let best = -2,
            bx = 0,
            by = 0
          const sp = rad > 8 ? 2 : 1,
            at = (dx, dy) => {
              const c = val(dx, dy) - (0.004 * Math.hypot(dx, dy) * 6) / rad
              if (c > best) {
                best = c
                bx = dx
                by = dy
              }
            }
          for (let dy = -rad; dy <= rad; dy += sp) for (let dx = -rad; dx <= rad; dx += sp) at(dx, dy)
          if (sp > 1) {
            const X = bx,
              Y = by
            for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (i || j) at(X + i, Y + j)
          }
          if (best < TH || Math.abs(bx) >= rad || Math.abs(by) >= rad) continue
          const c0 = val(bx, by),
            sub = (a, b) => {
              const k = a + b - 2 * c0
              return k < -1e-6 ? Math.max(-0.5, Math.min(0.5, (a - b) / 2 / k)) : 0
            },
            fx = bx + sub(val(bx - 1, by), val(bx + 1, by)),
            fy = by + sub(val(bx, by - 1), val(bx, by + 1)),
            i = id[o],
            m = cam(s),
            q = put(p, [P[3 * i], P[3 * i + 1], P[3 * i + 2]]),
            wq = m[3] * q[0] + m[7] * q[1] + m[11] * q[2] + m[15]
          M.push([
            s,
            i,
            W * (0.5 + (0.5 * (m[0] * q[0] + m[4] * q[1] + m[8] * q[2] + m[12])) / wq) + fx,
            H * (0.5 - (0.5 * (m[1] * q[0] + m[5] * q[1] + m[9] * q[2] + m[13])) / wq) + fy,
            c0,
            W,
            H
          ])
        }
    }
    return M
  }
  const gn = (p, M, sig, Q = ICP && sig ? pairs3(p, sig > 4 ? 0.024 : sig > 2 ? 0.016 : 0.01) : []) => {
    const res = p => {
      const R = exp(p.slice(0, 3)),
        k = Math.exp(p[6])
      return M.flatMap(([s, i, u, v, , W, H]) => {
        const a = P[3 * i] - OFF[0],
          b = P[3 * i + 1] - OFF[1],
          c = P[3 * i + 2] - OFF[2],
          q = [0, 1, 2].map(e => p[3 + e] + k * (R[3 * e] * a + R[3 * e + 1] * b + R[3 * e + 2] * c)),
          m = cam(s),
          w = m[3] * q[0] + m[7] * q[1] + m[11] * q[2] + m[15]
        return [
          W * (0.5 + (0.5 * (m[0] * q[0] + m[4] * q[1] + m[8] * q[2] + m[12])) / w) - u,
          H * (0.5 - (0.5 * (m[1] * q[0] + m[5] * q[1] + m[9] * q[2] + m[13])) / w) - v
        ]
      })
    }
    for (let t = 0; t < 12; t++) {
      const r = res(p),
        J = p.map((_, k) => {
          const q = p.slice()
          q[k] += 1e-5
          return res(q).map((v, i) => (v - r[i]) / 1e-5)
        }),
        A = new Float64Array(49),
        g = new Float64Array(7),
        per = {}
      for (const m of M) per[m[0]] = (per[m[0]] ?? 0) + 1
      for (let i = 0; i < r.length; i++) {
        const j = i & ~1,
          m = M[i >> 1],
          w = (m[4] - 0.6) / Math.sqrt(per[m[0]]) / (1 + (r[j] ** 2 + r[j + 1] ** 2) / sig / sig) ** 2
        for (let a = 0; a < 7; a++) {
          g[a] -= w * J[a][i] * r[i]
          for (let b = 0; b < 7; b++) A[7 * a + b] += w * J[a][i] * J[b][i]
        }
      }
      if (Q.length) {
        const PX = 900,
          f = p => {
            const R = exp(p.slice(0, 3)),
              k = Math.exp(p[6])
            return Q.flatMap(([i, X]) => {
              const a = P[3 * i] - OFF[0],
                b = P[3 * i + 1] - OFF[1],
                c = P[3 * i + 2] - OFF[2]
              return [0, 1, 2].map(e => PX * (p[3 + e] + k * (R[3 * e] * a + R[3 * e + 1] * b + R[3 * e + 2] * c) - X[e]))
            })
          },
          r3 = f(p),
          J3 = p.map((_, k) => {
            const q = p.slice()
            q[k] += 1e-5
            return f(q).map((v, i) => (v - r3[i]) / 1e-5)
          }),
          s3 = Math.max(3, sig),
          W0 = (ICP * 0.35 * Math.sqrt(M.length) * views.length ** 0.5) / TP.length
        for (let i = 0; i < r3.length; i++) {
          const j = i - (i % 3),
            w = W0 / (1 + (r3[j] ** 2 + r3[j + 1] ** 2 + r3[j + 2] ** 2) / s3 / s3) ** 2
          for (let a = 0; a < 7; a++) {
            g[a] -= w * J3[a][i] * r3[i]
            for (let b = 0; b < 7; b++) A[7 * a + b] += w * J3[a][i] * J3[b][i]
          }
        }
      }
      for (let a = 0; a < 7; a++) A[8 * a] *= 1.0001
      const d = solve(A, g, 7)
      if (!d.every(Number.isFinite)) break
      p = p.map((v, k) => v + d[k])
    }
    const r = res(p),
      e = M.map((_, i) => Math.hypot(r[2 * i], r[2 * i + 1]))
    return [p, e]
  }
  const h = hi - lo,
    cache = {},
    small = den => (cache[den] ??= near.map(s => [s, pyr(s, den)])),
    clear = () => (cache.all ??= views.map(s => [s, pyr(s, 2)]))
  const board = im => ({z: new Float32Array(im[0][1].W * im[0][1].H), id: new Int32Array(im[0][1].W * im[0][1].H)})
  function session(seed) {
    const r = rng(seed * 7919 + 13),
      G = () => r() + r() + r() + r() - 2,
      I2 = small(4),
      I = clear(),
      B2 = board(I2),
      p2 = pick(r, 16000)
    // 둘레를 좁혀 가며 더 나은 자리를 찾는다
    const climb = (p, IM, pts, B, sg, N, band, shape = 0) => {
      // shape를 주면 뿔과 정수리가 몸 모형의 면에 얼마나 붙는지도 함께 본다.
      const rate = p => {
        const s = total(p, IM, pts, B)
        return shape && s > -1 ? s + shape * hug(p) : s
      }
      let b = rate(p),
        g = 1
      for (let t = 0; t < N; t++) {
        const c = app(
            exp(p.slice(0, 3)),
            MID.map((v, k) => v - OFF[k])
          ).map((v, k) => p[3 + k] + Math.exp(p[6]) * v),
          dw = [G(), G(), G()].map(v => v * sg * g * 2),
          w = logR(mul(exp(dw), exp(p.slice(0, 3)))),
          ls = Math.max(band[0], Math.min(band[1], p[6] + G() * sg * g * 1.5)),
          v = app(
            exp(w),
            MID.map((v, k) => v - OFF[k])
          ),
          q = [...w, ...c.map((t, k) => t + G() * sg * g * h * 0.3 - Math.exp(ls) * v[k]), ls],
          s = rate(q)
        if (s > b) {
          b = s
          p = q
          g = Math.min(2, g * 1.25)
        } else g = Math.max(0.04, g * 0.985)
      }
      return [b, p]
    }
    const polish = (list, ST) => {
      const fin = []
      for (const [s0, p0] of list) {
        let p = p0,
          M,
          good = 0
        for (const [rad, rr, sig] of ST) {
          M = flow(p, 2, rad, rr, I)
          if (M.length < 25) {
            good = 0
            break
          }
          const [q, e] = gn(p, M, sig)
          p = q
          const g = M.filter((_, i) => e[i] < 2)
          good = g.reduce((a, m) => a + m[4], 0) * (new Set(g.map(m => m[0])).size > 1)
          M.g = g.length
        }
        const c = total(p, I2, p2, B2)
        const top3 = crown(pairs3(p, 0.01), 0.01)
        fin.push([
          c < -1 ? 0 : good + (ICP === 1 ? 30 * c + 200 * top3 : 60 * c + 100 * top3),
          p,
          {top: top3, good: M.g ?? 0, all: M.length, cover: c},
          s0,
          p0
        ])
      }
      return fin
    }
    // 좋은 자리의 둘레를 흔들어 다시 푼다
    const shake = p => {
      const c = app(
          exp(p.slice(0, 3)),
          MID.map((v, k) => v - OFF[k])
        ).map((v, k) => p[3 + k] + Math.exp(p[6]) * v),
        w = logR(mul(exp([G() * 0.07, G() * 0.07, G() * 0.04]), exp(p.slice(0, 3)))),
        ls = p[6] + G() * 0.03,
        v = app(
          exp(w),
          MID.map((v, k) => v - OFF[k])
        )
      return [...w, ...c.map((t, k) => t + G() * 0.005 * h - Math.exp(ls) * v[k]), ls]
    }
    return {r, G, climb, polish, shake, p2, I2, B2}
  }
  return {
    begin({seed, tries, part = 0, parts = 1}) {
      ICP = 1
      // 큰 머리는 몸 사진을 넓게 덮어 처음 점수가 높다. 일꾼마다 크기의 구간을 나눠 맡는다.
      const from = Math.log((h * 0.16) / WIDE),
        wide = Math.log(0.45 / 0.16) / parts,
        band = [from + wide * part, from + wide * (part + 1)]
      const {r, G, climb, polish, p2, I2, B2} = session(seed),
        I4 = small(8),
        B = board(I4),
        pts = pick(r, 5000),
        out = []
      for (let t = 0; t < tries; t++) {
        const ls = band[0] + wide * r(),
          p = make(
            yaw0 + G() * 0.15,
            G() * 0.3,
            G() * 0.07,
            [pin[0] + G() * 0.02 * h, pin[1] + h * (0.01 + 0.17 * r()), pin[2] + (r() - 0.5) * 0.24 * h],
            ls
          ),
          s = total(p, I4, pts, B)
        if (out.length < 14 || s > out.at(-1)[0]) {
          out.push([s, p])
          out.sort((a, b) => b[0] - a[0])
          if (out.length > 14) out.pop()
        }
      }
      let top = out
        .map(([, p]) => climb(p, I4, pts, B, 0.06, 400, band))
        .sort((a, b) => b[0] - a[0])
        .slice(0, 3)
      top = top.map(([, p]) => climb(p, I4, pts, B, 0.05, 300, band, 0.6)).map(([, p]) => climb(p, I2, p2, B2, 0.02, 120, band, 0.6)).sort((a, b) => b[0] - a[0])
      return polish(top.slice(0, 2), [
        [16, 8, 8],
        [10, 8, 5],
        [6, 8, 3],
        [4, 8, 2]
      ])
    },
    again({seed, turn, from, weight}) {
      ICP = weight
      const {polish, shake} = session(seed)
      return polish(
        [0, 1].map(k => [0, shake(from[(turn + 4 * k) % from.length])]),
        [
          [8, 8, 5],
          [6, 8, 3],
          [4, 8, 2],
          [4, 8, 2]
        ]
      )
    }
  }
}
