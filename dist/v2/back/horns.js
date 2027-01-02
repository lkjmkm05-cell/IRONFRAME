// 뿔처럼 가는 부품은 깊이를 재기 어렵지만 사진의 윤곽은 또렷하다. 네 사진의 윤곽이 겹치는 자리를 따라 단면을 이어 새로 세운다.
import {proj} from './depth.js'

const THIN = 0.0075, // 이보다 반지름이 작은 부분만 가는 부품으로 본다
  CELL = 0.002,
  STEP = 0.0012,
  SIDES = 20,
  LO = [-0.2, 0.317, -0.1],
  HI = [0.2, 0.48, 0.11]

const sub = (a, b) => a.map((v, k) => v - b[k]),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  add = (a, b, t) => a.map((v, k) => v + t * b[k]),
  unit = a => {
    const l = Math.hypot(...a) || 1
    return a.map(v => v / l)
  },
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// 칸마다 on이 아닌 가장 가까운 칸까지의 거리
export function reach(on, w, h) {
  const D = new Float32Array(w * h)
  for (let q = 0; q < D.length; q++) D[q] = on[q] ? 1e6 : 0
  const r = Math.SQRT2
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const q = y * w + x
      if (!D[q]) continue
      if (x) D[q] = Math.min(D[q], D[q - 1] + 1)
      if (y) {
        D[q] = Math.min(D[q], D[q - w] + 1)
        if (x) D[q] = Math.min(D[q], D[q - w - 1] + r)
        if (x < w - 1) D[q] = Math.min(D[q], D[q - w + 1] + r)
      }
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const q = y * w + x
      if (!D[q]) continue
      if (x < w - 1) D[q] = Math.min(D[q], D[q + 1] + 1)
      if (y < h - 1) {
        D[q] = Math.min(D[q], D[q + w] + 1)
        if (x < w - 1) D[q] = Math.min(D[q], D[q + w + 1] + r)
        if (x) D[q] = Math.min(D[q], D[q + w - 1] + r)
      }
    }
  return D
}

// 둥근 붓이 들어가지 않는 가는 부분
export function slim(on, w, h, r) {
  const inner = reach(on, w, h),
    far = reach(
      Uint8Array.from(inner, v => (v > r ? 0 : 1)),
      w,
      h
    )
  return Uint8Array.from(on, (v, q) => (v && far[q] > r + 1 ? 1 : 0))
}

// views: {eye, at(X) → 반 크기 사진의 자리, mask, photo, w, h}
function windows(views) {
  return views.map(v => {
    let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9]
    for (let c = 0; c < 8; c++) {
      const [x, y] = v.at([0, 1, 2].map(k => ((c >> k) & 1 ? HI[k] : LO[k])))
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
    x0 = Math.max(0, Math.floor(x0))
    y0 = Math.max(0, Math.floor(y0))
    x1 = Math.min(v.w, Math.ceil(x1))
    y1 = Math.min(v.h, Math.ceil(y1))
    const w = Math.max(1, x1 - x0),
      h = Math.max(1, y1 - y0),
      on = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) on[y * w + x] = v.mask[(y + y0) * v.w + x + x0] ? 1 : 0
    const a = v.at([0, 0.34, 0]),
      side = unit(cross(sub(v.eye, [0, 0.34, 0]), [0, 1, 0])),
      b = v.at(add([0, 0.34, 0], side, 0.01)),
      scale = Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.01
    return {...v, x0, y0, W: w, H: h, on, scale, thin: slim(on, w, h, THIN * scale)}
  })
}
// 2 가는 부분, 1 기체, 0 배경, -1 사진 밖
const look = (v, X) => {
  const [a, b] = v.at(X),
    x = Math.round(a) - v.x0,
    y = Math.round(b) - v.y0
  if (x < 0 || y < 0 || x >= v.W || y >= v.H) return -1
  const q = y * v.W + x
  return v.thin[q] ? 2 : v.on[q]
}

// 가는 부분이 세 장 넘게 겹치고 어느 사진에서도 배경이 아닌 덩어리
function lumps(vs) {
  const n = [0, 1, 2].map(k => Math.round((HI[k] - LO[k]) / CELL)),
    V = new Uint8Array(n[0] * n[1] * n[2]),
    at = q => [q % n[0], ((q / n[0]) | 0) % n[1], (q / n[0] / n[1]) | 0].map((g, k) => LO[k] + (g + 0.5) * CELL)
  for (let q = 0; q < V.length; q++) {
    const X = at(q)
    let t = 0
    for (const v of vs) {
      const s = look(v, X)
      if (s === 0) {
        t = -1
        break
      }
      if (s === 2) t++
    }
    if (t >= 3) V[q] = 1
  }
  const out = [],
    near = []
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) if (a || b || c) near.push((a * n[1] + b) * n[0] + c)
  for (let q = 0; q < V.length; q++) {
    if (V[q] !== 1) continue
    const list = [q]
    V[q] = 2
    for (let i = 0; i < list.length; i++)
      for (const d of near)
        if (V[list[i] + d] === 1) {
          V[list[i] + d] = 2
          list.push(list[i] + d)
        }
    out.push(list.map(at))
  }
  return out
}

// 덩어리의 긴 방향
function axis(pts) {
  const c = [0, 1, 2].map(k => pts.reduce((a, p) => a + p[k], 0) / pts.length),
    M = [0, 1, 2].map(i => [0, 1, 2].map(j => pts.reduce((a, p) => a + (p[i] - c[i]) * (p[j] - c[j]), 0) / pts.length))
  let d = unit([1, 1, 0.3])
  const grow = v => M.map(r => dot(r, v))
  if (dot(grow([1, 0, 0]), [1, 0, 0]) && M[0][1] < 0) d = unit([1, -1, 0.3])
  for (let i = 0; i < 60; i++) d = unit(grow(d))
  const long = dot(grow(d), d),
    all = M[0][0] + M[1][1] + M[2][2]
  return {c, d, long, rest: all - long}
}

// 긴 방향을 따라 단면을 이어 관을 만든다. 윤곽이 말해 주지 않는 깊이는 너비만큼만 둔다
function tube(pts, vs, trim) {
  let {c, d} = axis(pts)
  let t = pts.map(p => dot(sub(p, c), d)),
    lo = Math.min(...t),
    hi = Math.max(...t)
  // 머리통이 이어지는 쪽이 뿌리다
  const solid = s => [0.004, 0.007, 0.01].reduce((n, e) => n + vs.filter(v => look(v, add(c, d, s + Math.sign(s) * e)) === 1).length, 0)
  if (solid(hi) > solid(lo)) {
    d = d.map(v => -v)
    t = t.map(v => -v)
    ;[lo, hi] = [-hi, -lo]
  }
  const gaze = unit(vs.map(v => unit(sub(v.eye, c))).reduce((a, v) => add(a, v, 1))),
    wide = unit(cross(d, gaze)),
    deep = cross(wide, d),
    good = X => {
      let n = 0
      for (const v of vs) {
        const s = look(v, X)
        if (s === 0) return false
        if (s === 2) n++
      }
      return n >= 3
    }
  const R = 0.018,
    F = 0.0006,
    rows = []
  for (let s = lo - STEP; s <= hi + 2 * CELL; s += STEP) {
    const near = pts.filter((_, i) => Math.abs(t[i] - s) < 2 * CELL)
    if (!near.length) continue
    const o = add(c, d, s),
      m = near.reduce((a, p) => add(a, p, 1 / near.length), [0, 0, 0]),
      u0 = dot(sub(m, o), wide),
      v0 = dot(sub(m, o), deep)
    let n = 0,
      w = 0
    const on = [],
      k = Math.ceil(R / F)
    for (let a = -k; a <= k; a++)
      for (let b = -k; b <= k; b++) {
        const x = u0 + a * F,
          y = v0 + b * F
        if (!good(add(add(o, wide, x), deep, y))) continue
        on.push([x, y])
        n++
        w += y
      }
    if (n < 6) continue
    w /= n
    // 너비는 사진이 정하고, 깊이는 너비에 견주어 제한한다
    const band = on.filter(p => Math.abs(p[1] - w) < 2 * F).map(p => p[0]),
      left = Math.min(...band),
      right = Math.max(...band)
    if (!band.length) continue
    const half = (right - left) / 2 + F / 2
    rows.push({s, o, m: (left + right) / 2, w, half, cap: Math.max(0.0012, half * 0.9)})
  }
  // 비스듬히 잘려 좁아진 뿌리 쪽 단면은 버린다
  const usual = rows.map(r => r.half).sort((a, b) => a - b)[rows.length >> 1]
  let drop = 0
  while (drop < rows.length / 3 && rows[drop].half < 0.8 * usual) drop++
  rows.splice(0, drop)
  if (rows.length < 8) return null
  // 뿌리는 모든 사진에서 머리통에 묻힐 때까지 늘인다
  const from = rows[0].s
  for (let k = 1, deepIn = 0; k < 20 && deepIn < 3; k++) {
    const r = rows[0],
      o = add(c, d, from - k * STEP)
    if (vs.every(v => look(v, add(add(o, wide, r.m), deep, r.w)) === 1)) deepIn++
    rows.unshift({...r, s: from - k * STEP, o})
  }
  // 단면의 중심과 깊이를 고르게 편다
  const soft = (key, times) => {
    for (let i = 0; i < times; i++) {
      const a = rows.map(r => r[key])
      rows.forEach((r, j) => (r[key] = (a[Math.max(0, j - 1)] + 2 * a[j] + a[Math.min(a.length - 1, j + 1)]) / 4))
    }
  }
  soft('w', 12)
  soft('m', 2)
  soft('cap', 4)
  for (const r of rows) if (r.s < from) r.m = rows.find(q => q.s >= from).m
  const free = X => vs.every(v => look(v, X) !== 0)
  for (const r of rows) {
    if (r.s < from && !trim) continue
    // 가운데에서 사방으로 나아가 윤곽에 닿는 곳까지. 깊은 쪽은 둥글게 닫는다
    r.ring = []
    for (let a = 0; a < SIDES; a++) {
      const g = (2 * Math.PI * a) / SIDES,
        x = Math.cos(g),
        y = Math.sin(g),
        p = (Math.abs(x) ** 3 + Math.abs(y) ** 3) ** (-1 / 3),
        q = [1.15 * r.half * p * x, r.cap * p * y],
        at = t => add(add(r.o, wide, r.m + t * q[0]), deep, r.w + t * q[1])
      let t = 0
      while (t < 1 && free(at(t + 0.05))) t += 0.05
      r.ring.push([t * q[0], t * q[1]])
    }
  }
  const first = rows.find(r => r.ring)
  for (const r of rows) r.ring ??= first.ring.map(p => [...p])
  for (let i = 0; i < 2; i++) {
    const old = rows.map(r => r.ring.map(p => [...p]))
    rows.forEach((r, j) =>
      r.ring.forEach((p, a) => {
        for (const k of [0, 1]) p[k] = (old[Math.max(0, j - 1)][a][k] + 2 * old[j][a][k] + old[Math.min(old.length - 1, j + 1)][a][k]) / 4
      })
    )
  }
  return {rows, c, d, wide, deep, from}
}

// 관을 점과 면으로 바꾼다
function build(T) {
  const {rows, d, wide, deep} = T,
    P = [],
    I = [],
    mid = []
  const ring = (r, k, size) => {
    const o = add(add(add(r.o, d, k), wide, r.m), deep, r.w)
    for (const [x, y] of r.ring) {
      P.push(...add(add(o, wide, x * size), deep, y * size))
      mid.push(o)
    }
  }
  for (const r of rows) ring(r, 0, 1)
  ring(rows.at(-1), STEP * 0.3, 0.8)
  ring(rows.at(-1), STEP * 0.5, 0.45)
  const n = P.length / 3 / SIDES
  for (let j = 0; j < n - 1; j++)
    for (let a = 0; a < SIDES; a++) {
      const b = (a + 1) % SIDES,
        q = j * SIDES
      I.push(q + a, q + b, q + SIDES + b, q + a, q + SIDES + b, q + SIDES + a)
    }
  for (let a = 1; a < SIDES - 1; a++) I.push((n - 1) * SIDES, (n - 1) * SIDES + a, (n - 1) * SIDES + a + 1)
  // 겉이 밖을 보게 한다
  const at = i => P.slice(3 * i, 3 * i + 3)
  let out = 0
  for (let i = 0; i < I.length; i += 3) {
    const a = at(I[i])
    out += Math.sign(dot(cross(sub(at(I[i + 1]), a), sub(at(I[i + 2]), a)), sub(a, mid[I[i]])))
  }
  if (out < 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]
  return {P, I, mid}
}

// 세운 뿔이 사진의 윤곽과 얼마나 겹치는지. 가장 나쁜 사진의 값
function match({P, I}, vs) {
  let worst = 1
  for (const v of vs) {
    const S = new Uint8Array(v.W * v.H)
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map(k => v.at(P.slice(3 * I[t + k], 3 * I[t + k] + 3)).map((g, j) => g - (j ? v.y0 : v.x0))),
        A = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
      if (!A) continue
      for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))); y <= Math.min(v.H - 1, Math.max(a[1], b[1], c[1])); y++)
        for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))); x <= Math.min(v.W - 1, Math.max(a[0], b[0], c[0])); x++) {
          const e = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / A,
            f = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / A
          if (e >= 0 && f >= 0 && e + f <= 1) S[y * v.W + x] = 1
        }
    }
    let n = 0,
      bad = 0
    for (let q = 0; q < S.length; q++)
      if (S[q]) {
        n++
        if (!v.on[q]) bad++
      }
    if (n) worst = Math.min(worst, 1 - bad / n)
  }
  return worst
}

const inner = (v, X) => {
  const [a, b] = v.at(X),
    x = Math.round(a) - v.x0,
    y = Math.round(b) - v.y0
  for (const [i, j] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (v.on[(y + j) * v.W + x + i] === 0) return false
  return true
}
function paint({P, I, mid}, vs, gain) {
  const n = P.length / 3,
    N = new Float32Array(P.length),
    C = new Uint8Array(4 * n),
    got = new Uint8Array(n)
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => P.slice(3 * I[t + k], 3 * I[t + k] + 3)),
      w = cross(sub(b, a), sub(c, a))
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) N[3 * I[t + k] + j] += w[j]
  }
  for (let i = 0; i < n; i++) {
    const X = P.slice(3 * i, 3 * i + 3),
      m = unit([...N.subarray(3 * i, 3 * i + 3)]),
      // 윤곽 바로 안쪽에는 배경색이 묻어 있어 조금 가운데로 들어가서 잰다
      Y = add(X, sub(mid[i], X), 0.4),
      s = [0, 0, 0]
    let w = 0
    for (const v of vs) {
      const co = dot(m, unit(sub(v.eye, X)))
      if (co < 0.1 || look(v, Y) !== 2 || !inner(v, Y)) continue
      const [x, y] = v.at(Y).map(g => Math.round(2 * g)),
        t = co ** 4
      for (let a = -1; a < 2; a++)
        for (let b = -1; b < 2; b++) {
          const q = 3 * ((y + a) * 2 * v.w + x + b)
          for (let k = 0; k < 3; k++) s[k] += (t / 9) * v.photo[q + k]
        }
      w += t
    }
    if (!w) continue
    for (let k = 0; k < 3; k++) C[4 * i + k] = Math.min(255, (s[k] / w) * gain[k])
    got[i] = 1
  }
  // 보이지 않는 앞쪽과 뿌리는 이웃의 색을 잇는다
  for (let it = 0; it < 60; it++) {
    const up = []
    for (let i = 0; i < n; i++) {
      if (got[i]) continue
      const j = (i / SIDES) | 0,
        a = i % SIDES,
        near = [j * SIDES + ((a + 1) % SIDES), j * SIDES + ((a + SIDES - 1) % SIDES), i + SIDES, i - SIDES].filter(q => q >= 0 && q < n && got[q])
      if (near.length) up.push([i, [0, 1, 2].map(k => near.reduce((s, q) => s + C[4 * q + k], 0) / near.length)])
    }
    if (!up.length) break
    for (const [i, c] of up) {
      C.set(c, 4 * i)
      got[i] = 1
    }
  }
  for (let i = 0; i < n; i++) C[4 * i + 3] = 255
  return C
}

// made의 머리에서 뿔을 찾아 새 뿔로 바꾼다. 고친 뿔이 없으면 made를 그대로 돌려준다
export function horns(made, {cams, inv, eyes, masks, photos, width, height, gain, pos, mine}) {
  const vs = windows(
      cams.map((c, i) => ({
        eye: eyes[i],
        at: X => {
          const [x, y] = proj(c, inv(X))
          return [(c.x0 + (x + 0.5) / c.s) / 2, (c.y0 + (y + 0.5) / c.s) / 2]
        },
        mask: masks[i],
        photo: photos[i],
        w: width >> 1,
        h: height >> 1
      }))
    ),
    core = [-0.001, 0.325, 0.02],
    fixed = []
  for (const pts of lumps(vs)) {
    if (pts.length < 40) continue
    const a = axis(pts),
      near = Math.min(...pts.map(p => Math.hypot(...sub(p, core)))),
      long = Math.sqrt(12 * a.long)
    // 머리에서 떨어진 것과 길쭉하지 않은 것은 뿔이 아니다
    if (near > 0.075 || long < 0.018 || long < 2 * Math.sqrt(6 * a.rest)) continue
    // 뿌리를 그대로 밀어 넣어 보고, 윤곽을 벗어나면 뿌리도 윤곽에 맞춰 자른다
    let T, G, fit
    for (const trim of [false, true]) {
      T = tube(pts, vs, trim)
      if (!T) break
      G = build(T)
      fit = match(G, vs)
      if (fit >= 0.97) break
    }
    if (!T) continue
    if (fit < 0.9) continue
    fixed.push({...G, C: paint(G, vs, gain), T})
  }
  if (!fixed.length) return made
  // 옛 뿔: 새 뿔 둘레에 있고, 사진에서 머리통이나 몸 앞에 놓이지 않는 면
  const inside = p =>
    vs.filter(v => look(v, p) === 1).length < 2 &&
    fixed.some(({T}) => {
      const s = dot(sub(p, T.c), T.d),
        {rows} = T
      if (s < rows[0].s - 0.004 || s > rows.at(-1).s + 0.012) return false
      const r = rows[Math.max(0, Math.min(rows.length - 1, Math.round((s - rows[0].s) / STEP)))],
        x = dot(sub(p, r.o), T.wide) - r.m,
        y = dot(sub(p, r.o), T.deep) - r.w
      return Math.abs(x) < r.half + 0.009 && Math.abs(y) < r.cap + 0.02
    })
  const {X, J, C} = made,
    gone = Uint8Array.from(made.gone),
    J2 = [],
    X2 = [...X],
    C2 = [...C],
    mid = (A, a, b, c) => [0, 1, 2].map(k => (A[a + k] + A[b + k] + A[c + k]) / 3)
  for (let t = 0; t < J.length; t += 3) if (!inside(mid(X, 3 * J[t], 3 * J[t + 1], 3 * J[t + 2]))) J2.push(J[t], J[t + 1], J[t + 2])
  for (let f = 0; f < gone.length; f++) if (!gone[f] && mine(f) && inside(mid(pos, 9 * f, 9 * f + 3, 9 * f + 6))) gone[f] = 1
  for (const h of fixed) {
    const base = X2.length / 3
    for (const v of h.P) X2.push(v)
    for (const v of h.C) C2.push(v)
    for (const i of h.I) J2.push(base + i)
  }
  return {...made, X: Float32Array.from(X2), J: Uint32Array.from(J2), C: Uint8Array.from(C2), gone, horns: fixed.length}
}
