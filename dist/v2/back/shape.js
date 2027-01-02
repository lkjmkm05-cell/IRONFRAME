// 새 머리를 몸에 얹고, 가짜 면을 깎고, 좌우를 견주고, 남은 구멍을 메운다.
// 모든 길이는 키가 .875이고 목이 정해진 자리에 오도록 맞춘 좌표(build.js의 canon)에서 잰다.
import {W, N, proj} from './depth.js'
import {put} from './place.js'
import {lean} from './lean.js'
import {carve, rejoin} from './trim.js'
import {horns} from './horns.js'
import {repaint} from './repaint.js'
import {crown, far} from './crown.js'

// 목 위의 머리에 드는 새 면과, 몸 모형에서 머리 자리에 있는 면
export const above = (c, low) => c[1] > (Math.abs(c[0] + 0.001) > 0.058 ? 0.315 : low)
export const inHead = (c, low) => Math.abs(c[0] + 0.001) < (c[1] > 0.335 ? 0.11 : 0.066) && c[2] > -0.02 && c[1] > low - 0.008

// pb는 머리를 몸에 놓는 값, head와 wide는 {mesh,cams,fills}, back은 뒤쪽 사진, body는 몸 사진, pos·lab은 잘게 나눈 몸의 면이다.
export function sculpt({pb, head: narrow, wide, back, body, pos, lab, keys}, want = 60000) {
  const info = {keys},
    vw = body.width,
    vh = body.height,
    BW = 2 * vw,
    BH = 2 * vh,
    mw = back.width >> 1,
    mh = back.height >> 1,
    mk = back.masks,
    sc = Math.exp(pb[6])
  const L = {cams: narrow.cams},
    LW = {cams: wide.cams},
    ff = narrow.fills,
    fW = wide.fills,
    view = new Map(body.views.map(v => [v.slot, v])),
    seenFrom = list => list.filter(s => view.has(s))
  const H = info.keys.indexOf('head'),
    CH = info.keys.indexOf('chest')
  // 몸 좌표를 머리 사진의 좌표로 되돌린다
  const inv = (() => {
    const o = put(pb, [0, 0, 0]),
      c = [0, 1, 2].map(k =>
        put(
          pb,
          [0, 1, 2].map(j => (j === k ? 1 : 0))
        ).map((v, i) => v - o[i])
      ),
      s2 = c[0].reduce((a, v) => a + v * v, 0)
    return X => c.map(v => v.reduce((a, t, i) => a + t * (X[i] - o[i]), 0) / s2)
  })()
  const masked = (s, q) => view.get(s).mask[q]
  function model(add) {
    if (!add) return {P: pos, id: Int16Array.from(lab), one: new Uint8Array(lab.length)}
    const {gone, X, J} = add,
      keep = []
    for (let f = 0; f < lab.length; f++) if (!gone[f]) keep.push(f)
    const n = keep.length + J.length / 3,
      P = new Float32Array(9 * n),
      id = new Int16Array(n),
      one = new Uint8Array(n)
    keep.forEach((f, i) => {
      P.set(pos.subarray(9 * f, 9 * f + 9), 9 * i)
      id[i] = lab[f]
      one[i] = lab[f] === H || lab[f] === CH ? 1 : 0
    })
    for (let t = 0; t < J.length; t++) {
      const i = 3 * keep.length + t
      P.set(X.subarray(3 * J[t], 3 * J[t] + 3), 3 * i)
    }
    for (let i = keep.length; i < n; i++) id[i] = 99
    return {P, id, one, src: keep}
  }
  function draw(M, pr, w, h) {
    const z = new Float32Array(w * h).fill(1e9),
      at = new Int32Array(w * h).fill(-1),
      n = M.id.length,
      Q = new Float64Array(9)
    for (let f = 0; f < n; f++) {
      let bad = 0
      for (let c = 0; c < 3; c++) {
        const q = pr([M.P[9 * f + 3 * c], M.P[9 * f + 3 * c + 1], M.P[9 * f + 3 * c + 2]])
        Q[3 * c] = q[0]
        Q[3 * c + 1] = q[1]
        Q[3 * c + 2] = q[2]
        if (!(q[2] > 0)) bad = 1
      }
      if (bad) continue
      const a = (Q[3] - Q[0]) * (Q[7] - Q[1]) - (Q[4] - Q[1]) * (Q[6] - Q[0])
      if (!a || (M.one[f] && a > 0)) continue
      const x0 = Math.max(0, Math.ceil(Math.min(Q[0], Q[3], Q[6]))),
        x1 = Math.min(w - 1, Math.floor(Math.max(Q[0], Q[3], Q[6]))),
        y0 = Math.max(0, Math.ceil(Math.min(Q[1], Q[4], Q[7]))),
        y1 = Math.min(h - 1, Math.floor(Math.max(Q[1], Q[4], Q[7])))
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const u = ((x - Q[0]) * (Q[7] - Q[1]) - (y - Q[1]) * (Q[6] - Q[0])) / a,
            v = ((Q[3] - Q[0]) * (y - Q[1]) - (Q[4] - Q[1]) * (x - Q[0])) / a
          if (u < 0 || v < 0 || u + v > 1) continue
          const d = Q[2] + u * (Q[5] - Q[2]) + v * (Q[8] - Q[2]),
            q = y * w + x
          if (d < z[q]) {
            z[q] = d
            at[q] = f
          }
        }
    }
    return {z, at, w, h}
  }
  const backCam = i => X => proj(L.cams[i], inv(X)),
    bodyCam = (s, k = 0.5, ox = 0, oy = 0) => {
      const m = view.get(s).matrix
      return X => {
        const W = m[3] * X[0] + m[7] * X[1] + m[11] * X[2] + m[15]
        return [
          BW * k * (0.5 + (0.5 * (m[0] * X[0] + m[4] * X[1] + m[8] * X[2] + m[12])) / W) - ox,
          BH * k * (0.5 - (0.5 * (m[1] * X[0] + m[5] * X[1] + m[9] * X[2] + m[13])) / W) - oy,
          W
        ]
      }
    }
  const head = mid => Math.hypot(mid[0] + 0.001, mid[1] - 0.32, mid[2] - 0.03) < 0.13,
    cen = (M, f) => [0, 1, 2].map(k => (M.P[9 * f + k] + M.P[9 * f + 3 + k] + M.P[9 * f + 6 + k]) / 3)
  const photoBg = (i, x, y, c = L.cams[i], r = 4) => {
    const X = Math.round((c.x0 + (x + 0.5) / c.s) / 2),
      Y = Math.round((c.y0 + (y + 0.5) / c.s) / 2)
    if (X < r || Y < r || X >= mw - r || Y >= mh - r) return -1
    let n = 0
    for (let a = -r; a <= r; a += r) for (let b = -r; b <= r; b += r) n += mk[i][(Y + a) * mw + X + b] ? 1 : 0
    return n === 0 ? 1 : n === 9 ? 0 : -1
  }
  function score(M) {
    const o = {stray: 0, hole: 0, front: 0, deep: 0},
      per = []
    for (let i = 0; i < 4; i++) {
      const D = draw(M, backCam(i), W, W)
      let a = 0,
        b = 0,
        n = 0
      for (let y = 0; y < W; y++)
        for (let x = 0; x < W; x++) {
          const q = y * W + x,
            f = D.at[q],
            g = photoBg(i, x, y)
          if (g < 0) continue
          if (g === 1) {
            if (f >= 0 && head(cen(M, f))) a++
          } else {
            n++
            if (f < 0) b++
          }
        }
      per.push(((100 * a) / n).toFixed(2) + '/' + ((100 * b) / n).toFixed(2))
      o.stray += (100 * a) / n / 4
      o.hole += (100 * b) / n / 4
    }
    // 앞과 옆: 사진은 로봇인데 모델이 비었거나 면의 안쪽이 보이면 구멍, 사진은 배경인데 모델이 있으면 뜬 조각
    const fr = [],
      back = (pr, f) => {
        const q = [0, 3, 6].map(k => pr([M.P[9 * f + k], M.P[9 * f + k + 1], M.P[9 * f + k + 2]]))
        return (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0
      }
    o.fs = 0
    const fore = seenFrom([1, 2, 8, 3, 7])
    for (const s of fore) {
      const S = 440,
        c = bodyCam(s, 1)([-0.001, 0.32, 0.03]),
        pr = bodyCam(s, 1, c[0] - S / 2, c[1] - S / 2),
        D = draw(M, pr, S, S)
      let n = 0,
        h = 0,
        add = 0
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const f = D.at[y * S + x],
            X = Math.round((x + c[0] - S / 2) / 2),
            Y = Math.round((y + c[1] - S / 2) / 2)
          let k = 0
          for (let j = -2; j < 3; j += 2) for (let i = -2; i < 3; i += 2) k += masked(s, (Y + j) * vw + X + i) ? 1 : 0
          if (k === 9) {
            n++
            if (f < 0 || (M.id[f] !== 99 && back(pr, f))) h++
          } else if (k === 0 && f >= 0) add++
        }
      fr.push(s + ':' + ((100 * h) / n).toFixed(2) + '/' + ((100 * add) / n).toFixed(2))
      o.front += (100 * h) / n / fore.length
      o.fs += (100 * add) / n / fore.length
    }
    return {...o, per: per.join(' '), fr: fr.join(' ')}
  }

  // 1. 새 머리와 목 둘레를 얹고, 새 사진에 비추어 실제로 없는 몸의 면을 찾는다
  function assemble() {
    const BOT = 0.266,
      RIM = 0.215,
      cx = -0.001
    // 몸 모형에서 가장 가까운 면이 어느 부품인지
    const size = 0.012,
      spot = (x, y, z) => (Math.floor(x / size) + 500) * 1e6 + (Math.floor(y / size) + 500) * 1e3 + Math.floor(z / size) + 500,
      zone = new Map()
    for (let f = 0; f < lab.length; f++) {
      const c = [0, 1, 2].map(k => (pos[9 * f + k] + pos[9 * f + 3 + k] + pos[9 * f + 6 + k]) / 3)
      if (Math.hypot(c[0] - cx, c[1] - 0.32, c[2] - 0.03) > 0.22) continue
      const q = spot(...c)
      zone.has(q) ? zone.get(q).push([c, lab[f]]) : zone.set(q, [[c, lab[f]]])
    }
    const partAt = p => {
      let d = size * 1.5,
        own = -1
      for (let x = -1; x < 2; x++)
        for (let y = -1; y < 2; y++)
          for (let z = -1; z < 2; z++)
            for (const [c, l] of zone.get(spot(p[0] + x * size, p[1] + y * size, p[2] + z * size)) ?? []) {
              const t = Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2])
              if (t < d) {
                d = t
                own = l
              }
            }
      return own
    }
    function part({P, I, C}, p, own) {
      const m = P.length / 3,
        X = new Float32Array(3 * m)
      for (let i = 0; i < m; i++) X.set(put(p, [P[3 * i], P[3 * i + 1], P[3 * i + 2]]), 3 * i)
      const nm = new Float32Array(3 * m)
      for (let t = 0; t < I.length; t += 3) {
        const [a, b, c] = [3 * I[t], 3 * I[t + 1], 3 * I[t + 2]],
          u = [0, 1, 2].map(k => X[b + k] - X[a + k]),
          v = [0, 1, 2].map(k => X[c + k] - X[a + k]),
          w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        for (const i of [a, b, c]) for (let k = 0; k < 3; k++) nm[i + k] += w[k]
      }
      for (let i = 0; i < m; i++) {
        const l = Math.hypot(nm[3 * i], nm[3 * i + 1], nm[3 * i + 2]) || 1
        for (let k = 0; k < 3; k++) nm[3 * i + k] /= l
      }
      const ok = new Uint8Array(m)
      for (let i = 0; i < m; i++)
        ok[i] = C[4 * i + 3] && own([X[3 * i], X[3 * i + 1], X[3 * i + 2]], [nm[3 * i], nm[3 * i + 1], nm[3 * i + 2]], C, i) ? 1 : 0
      return {X, I, C, nm, ok, m}
    }
    // 머리에 둘러싸인 작은 다른 색은 센서나 무늬다. 함께 가져온다
    const inlay = (q, odd) => {
      const par = Int32Array.from({length: q.m}, (_, i) => i),
        fd = x => {
          while (par[x] !== x) x = par[x] = par[par[x]]
          return x
        },
        open = new Set(),
        count = new Map()
      let all = 0
      for (const v of q.ok) all += v
      for (let t = 0; t < q.I.length; t += 3)
        for (let k = 0; k < 3; k++) {
          const a = q.I[t + k],
            b = q.I[t + ((k + 1) % 3)]
          if (odd[a] && odd[b]) par[fd(a)] = fd(b)
        }
      for (let t = 0; t < q.I.length; t += 3)
        for (let k = 0; k < 3; k++) {
          const a = q.I[t + k],
            b = q.I[t + ((k + 1) % 3)]
          if (odd[a] && !odd[b] && !q.ok[b]) open.add(fd(a))
          if (odd[b] && !odd[a] && !q.ok[a]) open.add(fd(b))
        }
      for (let i = 0; i < q.m; i++) if (odd[i]) count.set(fd(i), (count.get(fd(i)) ?? 0) + 1)
      for (let i = 0; i < q.m; i++) if (odd[i] && !open.has(fd(i)) && count.get(fd(i)) < 0.05 * all) q.ok[i] = 1
    }
    const big = (q, share = 0.02) => {
      let J = []
      for (let t = 0; t < q.I.length; t += 3) if (q.ok[q.I[t]] && q.ok[q.I[t + 1]] && q.ok[q.I[t + 2]]) J.push(q.I[t], q.I[t + 1], q.I[t + 2])
      const par = Int32Array.from({length: q.m}, (_, i) => i),
        fd = x => {
          while (par[x] !== x) x = par[x] = par[par[x]]
          return x
        }
      for (let t = 0; t < J.length; t += 3) {
        par[fd(J[t])] = fd(J[t + 1])
        par[fd(J[t + 1])] = fd(J[t + 2])
      }
      const c = new Map()
      for (let t = 0; t < J.length; t += 3) {
        const r = fd(J[t])
        c.set(r, (c.get(r) ?? 0) + 1)
      }
      return J.filter(v => c.get(fd(v)) > (share * J.length) / 3)
    }
    function patch(X, C, J, most) {
      const e = new Set(),
        n = X.length / 3,
        key = (a, b) => a * n + b
      for (let t = 0; t < J.length; t += 3) for (let k = 0; k < 3; k++) e.add(key(J[t + k], J[t + ((k + 1) % 3)]))
      const nx = new Map()
      for (let t = 0; t < J.length; t += 3)
        for (let k = 0; k < 3; k++) {
          const a = J[t + k],
            b = J[t + ((k + 1) % 3)]
          if (!e.has(key(b, a))) nx.has(b) ? nx.get(b).push(a) : nx.set(b, [a])
        }
      const P = [],
        D = [],
        I = []
      let holes = 0
      const emit = loop => {
        const m = loop.length
        if (m < 3) return
        let len = 0
        for (let i = 0; i < m; i++) {
          const a = 3 * loop[i],
            b = 3 * loop[(i + 1) % m]
          len += Math.hypot(X[a] - X[b], X[a + 1] - X[b + 1], X[a + 2] - X[b + 2])
        }
        if (len > most) return
        holes++
        const cx = [0, 1, 2].map(k => loop.reduce((a, i) => a + X[3 * i + k], 0) / m),
          cc = [0, 1, 2].map(k => loop.reduce((a, i) => a + C[4 * i + k], 0) / m),
          c = n + P.length / 3
        P.push(...cx)
        D.push(...cc, 255)
        for (let i = 0; i < m; i++) I.push(loop[i], loop[(i + 1) % m], c)
      }
      // 한 점에서 두 구멍이 맞닿으면 나눠서 메운다
      for (const s of [...nx.keys()])
        while (nx.get(s)?.length) {
          const loop = [s],
            at = new Map([[s, 0]])
          let v = nx.get(s).pop()
          while (v !== undefined) {
            if (at.has(v)) {
              const i = at.get(v),
                sub = loop.splice(i)
              for (const q of sub) at.delete(q)
              emit(sub)
              loop.push(v)
              at.set(v, loop.length - 1)
              if (loop.length === 1 && !nx.get(v)?.length) break
            } else {
              at.set(v, loop.length)
              loop.push(v)
            }
            v = nx.get(v)?.pop()
          }
        }
      const X2 = new Float32Array(X.length + P.length),
        C2 = new Uint8Array(C.length + D.length)
      X2.set(X)
      X2.set(P, X.length)
      C2.set(C)
      C2.set(D, C.length)
      return {X: X2, C: C2, J: Uint32Array.from([...J, ...I].length < 1 ? [] : J.concat(I)), holes}
    }
    const box = q => (Math.abs(q[0] - cx) < 0.06 && q[1] > BOT) || (q[1] > 0.345 && Math.abs(q[0] - cx) < 0.1)
    // 목에서 머리와 몸통을 가르는 높이는 로봇마다 다르다. 뒤통수의 색과 등의 색을 견주어 머리 색인 곳만 남긴다.
    const tint = 24,
      side = Math.ceil(256 / tint),
      shade = (C, i) => (((C[4 * i] / tint) | 0) * side + ((C[4 * i + 1] / tint) | 0)) * side + ((C[4 * i + 2] / tint) | 0),
      palette = (mesh, inside) => {
        const {P, C} = mesh
        let n = new Float64Array(side ** 3),
          all = 0
        for (let i = 0; i < P.length / 3; i++) {
          if (!C[4 * i + 3] || !inside(put(pb, [P[3 * i], P[3 * i + 1], P[3 * i + 2]]))) continue
          n[shade(C, i)]++
          all++
        }
        for (const d of [1, side, side * side])
          n = n.map((v, i) => {
            const k = ((i / d) | 0) % side
            return 0.5 * v + 0.25 * (k ? n[i - d] : v) + 0.25 * (k < side - 1 ? n[i + d] : v)
          })
        return n.map(v => v / (all || 1))
      },
      headTint = palette(narrow.mesh, q => Math.abs(q[0] - cx) < 0.045 && q[1] > 0.3 && q[1] < 0.345 && q[2] < 0.06),
      backTint = palette(wide.mesh, q => Math.abs(q[0] - cx) < 0.07 && q[1] < 0.25),
      headish = (C, i) => headTint[shade(C, i)] > 0.5 * backTint[shade(C, i)]
    // 뒤통수의 아래 테두리가 낮은 로봇이 있다. 머리 색이 이어지는 데까지는 머리로 본다
    const odd = new Uint8Array(narrow.mesh.P.length / 3),
      B = part(narrow.mesh, pb, (q, n, C, i) => {
        const rim = q[1] > RIM && q[1] <= BOT && Math.abs(q[0] - cx) < 0.06
        if (!(rim || box(q)) || q[2] <= -0.045) return false
        if (-0.35 * n[2] + 0.6 * n[1] > -0.15 && n[2] < 0.55 && ((q[1] > 0.3 && !rim) || headish(C, i))) return true
        odd[i] = 1
        return false
      })
    inlay(B, odd)
    B.J = big(B)
    {
      const y = []
      for (const i of B.J) if (Math.abs(B.X[3 * i] - cx) < 0.05) y.push(B.X[3 * i + 1])
      y.sort((a, b) => a - b)
      info.low = Math.min(0.258, (y[(y.length * 0.01) | 0] ?? 1) - 0.004)
    }
    const cell = 0.004,
      key = (x, y, z) => (Math.floor(x / cell) + 500) * 1e6 + (Math.floor(y / cell) + 500) * 1e3 + Math.floor(z / cell) + 500,
      g = new Set()
    for (const i of B.J) g.add(key(B.X[3 * i], B.X[3 * i + 1], B.X[3 * i + 2]))
    // 목 둘레와 등판: 넓게 잰 면에서 머리에 없는 곳만 가져온다. 날개와 팔은 따로 움직이므로 몸 모형의 것을 쓴다
    const apart = new Set(['wingR', 'wingL', 'guardR', 'guardL', 'armR', 'armL'].map(k => info.keys.indexOf(k)).filter(k => k >= 0))
    const D = part(wide.mesh, pb, q => {
      const x = Math.abs(q[0] - cx)
      if (x > 0.1 || q[1] < 0.17 || q[1] > 0.34 || q[2] > 0.11) return false
      if (q[2] < -0.07) return false
      if (apart.has(partAt(q))) {
        if (q[2] < 0) return false
      } else if (x > 0.075) return false
      for (let x = -1; x < 2; x++)
        for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (g.has(key(q[0] + x * cell, q[1] + y * cell, q[2] + z * cell))) return false
      return true
    })
    D.J = big(D, 0.03)
    // 색조: 같은 자리가 몸 사진에서 어떤 색인지 견주어, 가까이 찍은 사진의 밝기와 색을 몸에 맞춘다
    const ratio = [[], [], []],
      rears = seenFrom([5, 4, 6]).map(s => [view.get(s), bodyCam(s, 1)])
    for (let j = 0; j < B.J.length; j += 31) {
      const i = B.J[j],
        X = [B.X[3 * i], B.X[3 * i + 1], B.X[3 * i + 2]]
      let best = 0.5,
        from = null
      for (const [v, pr] of rears) {
        const e = v.eye.map((t, k) => t - X[k]),
          d = (e[0] * B.nm[3 * i] + e[1] * B.nm[3 * i + 1] + e[2] * B.nm[3 * i + 2]) / Math.hypot(...e)
        if (d > best) {
          best = d
          from = [v, pr]
        }
      }
      if (!from) continue
      const [x, y] = from[1](X).map(Math.round),
        {rgb, mask} = from[0]
      if (x < 2 || y < 2 || x > BW - 3 || y > BH - 3 || !mask[(y >> 1) * vw + (x >> 1)]) continue
      const a = [0, 1, 2].map(k => rgb[3 * (y * BW + x) + k]),
        b = [0, 1, 2].map(k => B.C[4 * i + k])
      if (Math.min(...a, ...b) < 30 || Math.max(...a, ...b) > 250) continue
      for (let k = 0; k < 3; k++) ratio[k].push(a[k] / b[k])
    }
    const gB = ratio.map(r => (r.length < 50 ? 1 : Math.max(0.5, Math.min(2, r.sort((a, b) => a - b)[r.length >> 1]))))
    // 몸 사진의 흰 부분은 이미 하얗게 날아가 있기도 하다. 머리의 밝은 곳에 무늬가 남도록 밝기를 제한한다
    const light = []
    for (let j = 0; j < B.J.length; j += 31) light.push(Math.max(...[0, 1, 2].map(k => B.C[4 * B.J[j] + k] * gB[k])))
    light.sort((a, b) => a - b)
    const dim = Math.min(1, 226 / (light[(light.length * 0.7) | 0] || 1))
    for (let k = 0; k < 3; k++) gB[k] *= dim
    info.gain = gB
    const out = {X: [], C: [], J: []}
    for (const [q, gg] of [
      [B, gB],
      [D, gB]
    ]) {
      const id = new Int32Array(q.m).fill(-1)
      for (const i of q.J) {
        if (id[i] < 0) {
          id[i] = out.X.length / 3
          out.X.push(q.X[3 * i], q.X[3 * i + 1], q.X[3 * i + 2])
          for (let k = 0; k < 3; k++) out.C.push(Math.min(255, q.C[4 * i + k] * gg[k]))
          out.C.push(255)
        }
        out.J.push(id[i])
      }
    }
    {
      const q = patch(out.X, out.C, out.J, 0.09)
      out.X = [...q.X]
      out.C = [...q.C]
      out.J = [...q.J]
    }
    const gone = new Uint8Array(lab.length),
      GU = new Set(['guardR', 'guardL', 'armR', 'armL'].map(k => info.keys.indexOf(k))),
      wing = new Set(['wingR', 'wingL'].map(k => info.keys.indexOf(k)))
    const bgAt = (i, u, v) => {
      const c = L.cams[i],
        X = Math.round((c.x0 + (u + 0.5) / c.s) / 2),
        Y = Math.round((c.y0 + (v + 0.5) / c.s) / 2)
      if (X < 6 || Y < 6 || X > mw - 7 || Y > mh - 7) return -1
      for (let a = -5; a < 6; a += 5) for (let b = -5; b < 6; b += 5) if (mk[i][(Y + a) * mw + X + b]) return 0
      return 1
    }
    // 지금 머리의 앞쪽 면은 남긴다. 뒤쪽 사진에서 배경에 걸리거나, 잰 뒤통수보다 카메라 쪽에 떠 있거나, 뒤를 보는 면은 뺀다
    const eye = L.cams.map(c => put(pb, c.c)),
      TOL = 0.006
    const seen = new Uint8Array(lab.length)
    function look(f) {
      const p = pos.subarray(9 * f, 9 * f + 9),
        u = [0, 1, 2].map(k => p[3 + k] - p[k]),
        v = [0, 1, 2].map(k => p[6 + k] - p[k]),
        m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        l = Math.hypot(...m) || 1,
        r = {bg: 0, fl: 0, same: 0, n: 0}
      for (const g of [
        [1 / 3, 1 / 3, 1 / 3],
        [0.8, 0.1, 0.1],
        [0.1, 0.8, 0.1],
        [0.1, 0.1, 0.8]
      ]) {
        const q = [0, 1, 2].map(k => g[0] * p[k] + g[1] * p[3 + k] + g[2] * p[6 + k]),
          X = inv(q)
        for (let i = 0; i < 4; i++) {
          const e = eye[i].map((v, k) => v - q[k])
          if ((e[0] * m[0] + e[1] * m[1] + e[2] * m[2]) / l / Math.hypot(...e) < 0.08) continue
          /* 이 사진에는 이 면의 등이 보인다: 사진이 말해 주는 것이 없다 */ r.n++
          {
            const [a, b] = proj(L.cams[i], X)
            if (bgAt(i, a, b) === 1) {
              r.bg++
              continue
            }
          }
          let gap = null
          for (const [Q, G] of [
            [L, ff],
            [LW, fW]
          ]) {
            const [a, b, d] = proj(Q.cams[i], X),
              U = Math.round(a),
              V = Math.round(b)
            if (U < 0 || V < 0 || U >= W || V >= W) continue
            const z = G[i].d[V * W + U],
              D = G[i].D[V * W + U]
            if (z > 0 && D < 3) {
              gap = (z - d) * sc
              break
            }
          }
          if (gap === null) continue
          if (gap > TOL) r.fl++
          else if (gap > -0.02) r.same++
        }
      }
      return r
    }
    for (let f = 0; f < lab.length; f++) {
      if (GU.has(lab[f]) || wing.has(lab[f])) continue
      const at = [0, 1, 2].map(k => (pos[9 * f + k] + pos[9 * f + 3 + k] + pos[9 * f + 6 + k]) / 3),
        h = lab[f] === H
      if (!h && Math.hypot(at[0] - cx, at[1] - 0.32, at[2] - 0.03) > 0.17) continue
      const r = look(f)
      seen[f] = r.n
      if (h) {
        const w = r.bg >= 1 ? 'bg' : r.fl >= 1 ? 'front' : r.same >= 1 ? 'same' : r.n >= 12 ? 'turn' : 'keep'
        if (w !== 'keep') gone[f] = 1
      } else if (r.bg + r.fl >= 3) gone[f] = 1
    }
    // 둘레가 다 빠져 홀로 떠 있는 작은 조각을 지운다
    {
      const id = new Map(),
        pa = [],
        find = x => {
          while (pa[x] !== x) x = pa[x] = pa[pa[x]]
          return x
        },
        near = f =>
          (lab[f] === H || info.keys[lab[f]] === 'chest') && Math.hypot(pos[9 * f] - cx, pos[9 * f + 1] - 0.32, pos[9 * f + 2] - 0.03) < 0.19,
        V = new Map()
      for (let f = 0; f < lab.length; f++) {
        if (gone[f] || !near(f)) continue
        const v = [0, 3, 6].map(o => {
          const k = [0, 1, 2].map(e => Math.round(pos[9 * f + o + e] * 2e4)).join()
          let i = id.get(k)
          if (i === undefined) {
            i = pa.length
            pa.push(i)
            id.set(k, i)
          }
          return i
        })
        V.set(f, v)
        pa[find(v[0])] = find(v[1])
        pa[find(v[1])] = find(v[2])
      }
      const area = new Map()
      for (const [f, v] of V) {
        const p = pos.subarray(9 * f, 9 * f + 9),
          u = [0, 1, 2].map(k => p[3 + k] - p[k]),
          w = [0, 1, 2].map(k => p[6 + k] - p[k]),
          a = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2,
          r = find(v[0])
        area.set(r, (area.get(r) ?? 0) + a)
      }
      for (const [f, v] of V) if (area.get(find(v[0])) < 0.0006) gone[f] = 1
    }
    return {X: Float32Array.from(out.X), J: Uint32Array.from(out.J), C: Uint8Array.from(out.C), gone}
  }

  // 2. 머리의 좌우 대칭면을 찾아, 온전한 뿔을 뒤집어 빠진 쪽에 세운다
  function mirror({X, J, C, gone}) {
    const m = X.length / 3
    const s = 0.004,
      k = (x, y, z) => (Math.floor(x / s) + 500) * 1e6 + (Math.floor(y / s) + 500) * 1e3 + Math.floor(z / s) + 500,
      G = new Map()
    for (let i = 0; i < m; i += 5) {
      if (X[3 * i + 1] < 0.29 || X[3 * i + 1] > 0.365) continue
      const q = k(X[3 * i], X[3 * i + 1], X[3 * i + 2])
      G.has(q) ? G.get(q).push(i) : G.set(q, [i])
    }
    const near = (p, r, h) => {
      let d = r,
        b = -1
      for (let a = -h; a <= h; a++)
        for (let c = -h; c <= h; c++)
          for (let e = -h; e <= h; e++)
            for (const i of G.get(k(p[0] + a * s, p[1] + c * s, p[2] + e * s)) ?? []) {
              const t = Math.hypot(X[3 * i] - p[0], X[3 * i + 1] - p[1], X[3 * i + 2] - p[2])
              if (t < d) {
                d = t
                b = i
              }
            }
      return [b, d]
    }
    // 대칭면: 법선 n, 거리 c. 뒤집은 점이 제 면에 얹히는 평균 거리를 줄인다
    const P = []
    for (let i = 0; i < m; i += 397)
      if (X[3 * i + 1] > 0.29 && X[3 * i + 1] < 0.355 && Math.abs(X[3 * i]) < 0.05) P.push([X[3 * i], X[3 * i + 1], X[3 * i + 2]])
    const nrm = (a, b) => {
        const v = [1, a, b],
          l = Math.hypot(...v)
        return v.map(t => t / l)
      },
      flip = (p, [a, b, c]) => {
        const n = nrm(a, b),
          d = 2 * (n[0] * p[0] + n[1] * (p[1] - 0.32) + n[2] * (p[2] - 0.01) - c)
        return p.map((v, i) => v - d * n[i])
      },
      cost = (q, r, h) => P.reduce((t, p) => t + Math.min(r, near(flip(p, q), r, h)[1]), 0) / P.length
    let q = [0, 0, 0],
      st = [0.06, 0.06, 0.006],
      best = cost(q, 0.008, 2)
    for (let it = 0; it < 40; it++) {
      let hit = false
      for (let j = 0; j < 3; j++)
        for (const g of [1, -1]) {
          const t = q.slice()
          t[j] += g * st[j]
          const c = cost(t, 0.008, 2)
          if (c < best) {
            best = c
            q = t
            hit = true
          }
        }
      if (!hit) {
        st = st.map(v => v / 2)
        if (st[2] < 1e-5) break
      }
    }
    // 머리통 옆으로 솟은 뿔. 한쪽만 부서졌으면 온전한 쪽을 뒤집어 대신한다
    const dx = i => {
        const n = nrm(q[0], q[1])
        return n[0] * X[3 * i] + n[1] * (X[3 * i + 1] - 0.32) + n[2] * (X[3 * i + 2] - 0.01) - q[2]
      },
      onSide = s => i => X[3 * i + 1] > 0.335 && s * dx(i) > 0.024,
      area = on => {
        let s = 0
        for (let t = 0; t < J.length; t += 3) {
          if (![J[t], J[t + 1], J[t + 2]].every(on)) continue
          const [a, b, c] = [3 * J[t], 3 * J[t + 1], 3 * J[t + 2]],
            u = [0, 1, 2].map(k => X[b + k] - X[a + k]),
            w = [0, 1, 2].map(k => X[c + k] - X[a + k])
          s += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2
        }
        return s
      },
      sides = [1, -1].map(s => area(onSide(s))),
      full = sides[0] >= sides[1] ? 1 : -1,
      [most, least] = [Math.max(...sides), Math.min(...sides)]
    info.mirror = {fit: best, sides}
    const same = {X, J, C, gone, plane: q, even: best < 0.0045}
    if (!same.even || most < 2e-4 || least > 0.8 * most) return same
    const horn = onSide(full),
      stub = onSide(-full)
    // 뒤집은 뿔이 뒤쪽 사진에서도 기체 위에 놓여야 한다. 원래 한쪽에만 있는 뿔을 지어내지 않는다
    let inside = 0,
      shown = 0
    for (let i = 0; i < m; i += 7) {
      if (!horn(i)) continue
      const Y = inv(flip([X[3 * i], X[3 * i + 1], X[3 * i + 2]], q))
      for (let c = 0; c < 4; c++) {
        const [x, y] = proj(L.cams[c], Y),
          g = photoBg(c, x, y)
        if (g < 0) continue
        shown++
        if (g === 0) inside++
      }
    }
    info.mirror.inside = inside / (shown || 1)
    if (inside < 0.6 * shown) return same
    const X2 = Array.from(X),
      C2 = Array.from(C),
      J2 = [],
      id = new Map()
    for (let t = 0; t < J.length; t += 3) {
      const v = [J[t], J[t + 1], J[t + 2]]
      if (!v.every(stub)) J2.push(...v)
      if (v.every(horn)) {
        const w = v.map(i => {
          if (!id.has(i)) {
            id.set(i, X2.length / 3)
            X2.push(...flip([X[3 * i], X[3 * i + 1], X[3 * i + 2]], q))
            C2.push(C[4 * i], C[4 * i + 1], C[4 * i + 2], 255)
          }
          return id.get(i)
        })
        J2.push(w[0], w[2], w[1])
      }
    }
    return {...same, X: Float32Array.from(X2), J: Uint32Array.from(J2), C: Uint8Array.from(C2)}
  }
  // 사진 한 장에서라도 배경 앞에 놓이는 새 점. 턱 밑의 어두운 안쪽은 배경으로 잘못 나뉠 때가 많아 사진을 믿지 않는다
  const stray = p => {
    if (p[1] < info.low + 0.006 && Math.abs(p[0] + 0.001) < 0.06) return false
    const q = inv(p)
    return L.cams.some((c, i) => {
      const [x, y] = proj(c, q)
      return photoBg(i, x, y) === 1
    })
  }
  const flipper = MQ => {
    const v = [1, MQ[0], MQ[1]],
      l = Math.hypot(...v),
      MN = v.map(t => t / l)
    return p => {
      const d = 2 * (MN[0] * p[0] + MN[1] * (p[1] - 0.32) + MN[2] * (p[2] - 0.01) - MQ[2])
      return p.map((v, i) => v - d * MN[i])
    }
  }

  // 사진마다 머리가 찍힌 칸과, 그 경계에서 떨어진 거리. 머리의 색을 가릴 수 없으면 null
  function crowns({X, J}) {
    const list = LW.cams.map((c, i) => {
      const core = new Uint8Array(N),
        robot = new Uint8Array(N),
        photo = back.photos[i],
        spot = (x, y) => [Math.round(c.x0 + (x + 0.5) / c.s), Math.round(c.y0 + (y + 0.5) / c.s)]
      for (const j of J) {
        if (X[3 * j + 1] < info.low + 0.02 || X[3 * j + 1] > 0.35 || Math.abs(X[3 * j] + 0.001) > 0.045) continue
        const [x, y] = proj(c, inv([X[3 * j], X[3 * j + 1], X[3 * j + 2]])).map(Math.round)
        if (x > 1 && y > 1 && x < W - 2 && y < W - 2) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) core[(y + a) * W + x + b] = 1
      }
      for (let q = 0; q < N; q++) {
        const [u, v] = spot(q % W, (q / W) | 0).map(v => v >> 1)
        robot[q] = u >= 0 && v >= 0 && u < mw && v < mh && mk[i][v * mw + u] ? 1 : 0
      }
      const on = crown(
        (x, y) => {
          const [u, v] = spot(x, y)
          if (u < 0 || v < 0 || u >= back.width || v >= back.height) return null
          const q = 3 * (v * back.width + u)
          return [photo[q], photo[q + 1], photo[q + 2]]
        },
        robot,
        core
      )
      // 안쪽이면 음수, 바깥이면 양수
      if (!on) return null
      const o = far(on),
        n = far(on.map(v => 1 - v))
      return o.map((v, q) => v - n[q])
    })
    return list.every(Boolean) ? list : null
  }

  // 칸에 담은 거리를 조금 고르게 편다
  function even(F, n) {
    for (const d of [1, n[0], n[0] * n[1]]) {
      const G = F.slice()
      for (let q = 2 * d; q < F.length - 2 * d; q++) G[q] = (F[q - 2 * d] + 4 * F[q - d] + 6 * F[q] + 4 * F[q + d] + F[q + 2 * d]) / 16
      F = G
    }
    return F
  }
  // 칸 사이의 값. 덩어리를 담은 상자 밖이면 null
  function sample(G, X, {o, n, cell}) {
    const g = X.map((v, k) => (v - o[k]) / cell - 0.5),
      i = g.map(Math.floor),
      f = g.map((v, k) => v - i[k])
    if (i.some((v, k) => v < 0 || v >= n[k] - 1)) return null
    let s = 0
    for (let c = 0; c < 8; c++)
      s +=
        G[((i[2] + (c >> 2)) * n[1] + i[1] + ((c >> 1) & 1)) * n[0] + i[0] + (c & 1)] *
        (c & 1 ? f[0] : 1 - f[0]) *
        ((c >> 1) & 1 ? f[1] : 1 - f[1]) *
        (c >> 2 ? f[2] : 1 - f[2])
    return s
  }

  // 머리 옆으로 뻗은 짧은 뿔의 자리. 여기는 잰 그대로 둔다
  const side = p => Math.abs(p[0] + 0.001) > 0.028 && (p[1] > info.low + 0.045 || (p[1] > info.low - 0.012 && p[2] > 0.06))

  // 3. 앞 사진과 뒤 사진이 모두 허락하는 꽉 찬 덩어리. 밖에 있는 면은 가짜이고, 빈 곳은 이 겉면으로 메운다
  function solid(flip, heads) {
    // 머리 바로 아래의 아주 어두운 칸
    const murky = (i, x, y) => {
      const c = L.cams[i],
        u = c.x0 + (x + 0.5) / c.s,
        v = c.y0 + (y + 0.5) / c.s,
        q = 3 * (Math.round(v) * back.width + Math.round(u))
      if (!(back.photos[i][q] + back.photos[i][q + 1] + back.photos[i][q + 2] < 150)) return false
      const w = LW.cams[i],
        X = Math.round((u - w.x0) * w.s - 0.5),
        Y = Math.round((v - w.y0) * w.s - 0.5)
      for (let d = 4; d < 90; d += 4) if (X >= 0 && X < W && Y - d >= 0 && Y - d < W && heads[i][(Y - d) * W + X] < 0) return true
      return false
    }
    const cell = 0.002,
      o = [-0.14, 0.17, -0.1],
      n = [140, 150, 125],
      NV = n[0] * n[1] * n[2],
      id = (x, y, z) => (z * n[1] + y) * n[0] + x,
      at = (x, y, z) => [o[0] + (x + 0.5) * cell, o[1] + (y + 0.5) * cell, o[2] + (z + 0.5) * cell]
    const base = model(),
      V = new Uint8Array(NV).fill(1)
    // 앞 사진: 윤곽 밖이면 비었고, 지금 모델의 앞면보다 카메라 쪽이면 비었다
    const ZB = {}
    for (const s of seenFrom([1, 2, 8, 3, 7])) ZB[s] = draw(base, bodyCam(s, 0.5), vw, vh)
    const bodyBg = (s, x, y) => {
      if (x < 4 || y < 4 || x > vw - 5 || y > vh - 5) return false
      for (let a = -3; a < 4; a += 3) for (let b = -3; b < 4; b += 3) if (masked(s, (y + a) * vw + x + b)) return false
      return true
    }
    const cams = seenFrom([1, 2, 3, 4, 5, 6, 7, 8]).map(s => [s, bodyCam(s, 0.5)])
    for (let z = 0; z < n[2]; z++)
      for (let y = 0; y < n[1]; y++)
        for (let x = 0; x < n[0]; x++) {
          const q = id(x, y, z),
            X = at(x, y, z),
            kill = () => {
              V[q] = 0
            }
          for (const [s, pr] of cams) {
            const [a, b, d] = pr(X),
              u = Math.round(a),
              v = Math.round(b)
            if (bodyBg(s, u, v)) {
              kill('앞' + s)
              break
            }
            if (ZB[s] && s !== 3 && s !== 7 && u > 0 && v > 0 && u < vw && v < vh && ZB[s].at[v * vw + u] >= 0 && d < ZB[s].z[v * vw + u] - 0.001) {
              kill('앞깊이')
              break
            }
          }
          if (!V[q]) continue
          const I = inv(X)
          for (let i = 0; i < 4; i++) {
            const [a, b] = proj(L.cams[i], I)
            // 턱 밑의 어두운 안쪽은 배경으로 잘못 나뉠 때가 많다. 깎으면 목에 구멍이 난다
            if (!(heads && X[1] < info.low + 0.006 && Math.abs(X[0] + 0.001) < 0.075 && murky(i, a, b)) && photoBg(i, Math.round(a), Math.round(b)) === 1) {
              kill('뒤' + i)
              break
            }
            let g = null
            for (const [Q, G] of [
              [L, ff],
              [LW, fW]
            ]) {
              const [a, b, d] = proj(Q.cams[i], I),
                U = Math.round(a),
                Y = Math.round(b)
              if (U < 0 || Y < 0 || U >= W || Y >= W) continue
              const zz = G[i].d[Y * W + U],
                D = G[i].D[Y * W + U]
              if (zz > 0 && D < 3) {
                g = (zz - d) * sc
                break
              }
            }
            if (g !== null && g > 0.003) {
              kill('뒤깊이')
              break
            }
          }
        }
    // 사진에 머리가 찍힌 자리에서 머리보다 앞에 있는 칸은 비었다. 어깨가 머리 옆으로 부풀어 오르지 않는다
    let M = null
    if (heads) {
      M = new Uint8Array(NV)
      const spots = LW.cams.map(() => new Float32Array(3 * NV)),
        ZH = LW.cams.map(() => new Float32Array(N).fill(1e9))
      for (let z = 0; z < n[2]; z++)
        for (let y = 0; y < n[1]; y++)
          for (let x = 0; x < n[0]; x++) {
            const q = id(x, y, z)
            if (!V[q]) continue
            const I = inv(at(x, y, z))
            let all = true
            LW.cams.forEach((c, i) => {
              const [a, b, d] = proj(c, I),
                u = Math.round(a),
                v = Math.round(b)
              spots[i].set([u, v, d], 3 * q)
              if (!(u >= 0 && v >= 0 && u < W && v < W && heads[i][v * W + u] < 2)) all = false
            })
            if (!all) continue
            M[q] = 1
            LW.cams.forEach((_, i) => {
              const u = spots[i][3 * q],
                v = spots[i][3 * q + 1],
                d = spots[i][3 * q + 2]
              for (let a = Math.max(0, v - 3); a <= Math.min(W - 1, v + 3); a++)
                for (let b = Math.max(0, u - 3); b <= Math.min(W - 1, u + 3); b++) if (d < ZH[i][a * W + b]) ZH[i][a * W + b] = d
            })
          }
      for (let q = 0; q < NV; q++) {
        if (!V[q] || M[q] || side(at(q % n[0], ((q / n[0]) | 0) % n[1], (q / n[0] / n[1]) | 0))) continue
        for (let i = 0; i < 4; i++) {
          const u = spots[i][3 * q],
            v = spots[i][3 * q + 1]
          if (u < 0 || v < 0 || u >= W || v >= W || heads[i][v * W + u] > -3) continue
          if (spots[i][3 * q + 2] < ZH[i][v * W + u]) {
            V[q] = 0
            break
          }
        }
      }
    }
    // 머리는 좌우가 같다: 반대쪽에 없는 혹은 한쪽 사진이 못 본 자리일 뿐이다
    {
      const U = V.slice()
      let k = 0
      for (let z = 0; z < n[2]; z++)
        for (let y = 0; y < n[1]; y++)
          for (let x = 0; x < n[0]; x++) {
            const q = id(x, y, z)
            if (!U[q]) continue
            const X = at(x, y, z)
            if (X[1] < 0.27 || X[2] < -0.06 || Math.abs(X[0]) > 0.085) continue
            const g = flip(X).map((v, j) => Math.round((v - o[j]) / cell - 0.5))
            if (g.some((v, j) => v < 1 || v > n[j] - 2)) continue
            let hit = false
            for (const e of [0, 1, -1, n[0], -n[0], n[0] * n[1], -n[0] * n[1]])
              if (U[id(...g) + e]) {
                hit = true
                break
              }
            if (!hit) {
              V[q] = 0
              k++
            }
          }
    }
    // 가장 큰 덩어리만
    {
      const seen = new Int32Array(NV),
        st = new Int32Array(NV)
      let c = 0,
        bi = 0,
        bn = 0
      const d = [1, -1, n[0], -n[0], n[0] * n[1], -n[0] * n[1]]
      for (let q = 0; q < NV; q++) {
        if (!V[q] || seen[q]) continue
        c++
        let t = 0,
          k = 0
        st[t++] = q
        seen[q] = c
        while (t) {
          const p = st[--t]
          k++
          for (const e of d) {
            const r = p + e
            if (r >= 0 && r < NV && V[r] && !seen[r]) {
              seen[r] = c
              st[t++] = r
            }
          }
        }
        if (k > bn) {
          bn = k
          bi = c
        }
      }
      for (let q = 0; q < NV; q++) if (seen[q] !== bi) V[q] = 0
    }
    // 겉에서 떨어진 거리(칸). 안쪽은 음수
    const dist = on => {
      const D = new Float32Array(NV).fill(99),
        r = [1, Math.SQRT2, Math.sqrt(3)]
      for (let q = 0; q < NV; q++) if (V[q] === on) D[q] = 0
      for (const sg of [1, -1])
        for (let it = 0; it < 1; it++)
          for (let zz = 0; zz < n[2]; zz++)
            for (let yy = 0; yy < n[1]; yy++)
              for (let xx = 0; xx < n[0]; xx++) {
                const [x, y, z] = sg > 0 ? [xx, yy, zz] : [n[0] - 1 - xx, n[1] - 1 - yy, n[2] - 1 - zz],
                  q = id(x, y, z)
                let m = D[q]
                if (!m) continue
                for (let c = -1; c <= 0; c++)
                  for (let b = -1; b <= (c ? 1 : 0); b++)
                    for (let a = -1; a <= (c || b ? 1 : -1); a++) {
                      const X = x + sg * a,
                        Y = y + sg * b,
                        Z = z + sg * c
                      if (X < 0 || Y < 0 || Z < 0 || X >= n[0] || Y >= n[1] || Z >= n[2]) continue
                      const e = D[id(X, Y, Z)] + r[Math.abs(a) + Math.abs(b) + Math.abs(c) - 1]
                      if (e < m) m = e
                    }
                D[q] = m
              }
      return D
    }
    const out = dist(1),
      inn = dist(0),
      F = new Float32Array(NV)
    for (let q = 0; q < NV; q++) F[q] = (V[q] ? -(inn[q] - 0.5) : out[q] - 0.5) * cell
    return {o, n, cell, F, M}
  }

  // 전체의 일부(share)도 안 되는 떨어진 조각을 뺀다. spare인 점이 든 조각은 둔다
  function lumps(J, m, share, spare) {
    const up = Int32Array.from({length: m}, (_, i) => i),
      root = x => {
        while (up[x] !== x) x = up[x] = up[up[x]]
        return x
      },
      count = new Map(),
      safe = new Set()
    for (let t = 0; t < J.length; t += 3) {
      up[root(J[t])] = root(J[t + 1])
      up[root(J[t + 1])] = root(J[t + 2])
    }
    for (let t = 0; t < J.length; t += 3) count.set(root(J[t]), (count.get(root(J[t])) ?? 0) + 1)
    for (const v of J) if (spare(v)) safe.add(root(v))
    return Uint32Array.from(J.filter(v => safe.has(root(v)) || count.get(root(v)) > (share * J.length) / 3))
  }

  // 머리의 깊이가 옆으로 번져 생긴 면을 바로잡는다. 덩어리에서 조금 나온 점은 겉면으로 당기고, 많이 나온 점은 뺀다. 빈 자리는 덩어리의 겉면이 메운다
  function trust(made, box) {
    const {J} = made,
      X = made.X.slice(),
      {o, n, cell, M} = box,
      F = even(box.F, n),
      bad = new Uint8Array(X.length / 3),
      // 머리의 칸에서 세 칸 안
      crest = p => {
        const g = p.map((v, k) => Math.round((v - o[k]) / cell - 0.5))
        if (g.some((v, k) => v < 3 || v > n[k] - 4)) return false
        for (let z = -3; z < 4; z += 1.5) for (let y = -3; y < 4; y += 1.5) for (let x = -3; x < 4; x += 1.5) if (M[((g[2] + (z | 0)) * n[1] + g[1] + (y | 0)) * n[0] + g[0] + (x | 0)]) return true
        return false
      }
    for (let i = 0; i < bad.length; i++) {
      const p = [X[3 * i], X[3 * i + 1], X[3 * i + 2]],
        f = sample(F, p, box)
      // 머리 옆으로 뻗은 뿔은 여기서 다루지 않는다
      if (f === null || side(p)) continue
      if (f <= 0) continue
      if (f > (crest(p) ? 0.007 : 0.0015)) {
        bad[i] = 1
        continue
      }
      for (let it = 0; it < 3; it++) {
        const v = sample(F, p, box),
          d = [0, 1, 2].map(k => {
            const s = e => sample(F, p.map((t, j) => t + (j === k ? e : 0)), box)
            return (s(cell) ?? 0) - (s(-cell) ?? 0)
          }),
          l = Math.hypot(...d)
        if (v === null || v <= 0 || !l) break
        for (let k = 0; k < 3; k++) p[k] -= (v * d[k]) / l
      }
      X.set(p, 3 * i)
    }
    const kept = []
    // 당기면서 길게 늘어난 면은 머리와 어깨 사이를 잘못 잇던 것이다
    const long = (A, a, b) => Math.hypot(A[3 * a] - A[3 * b], A[3 * a + 1] - A[3 * b + 1], A[3 * a + 2] - A[3 * b + 2])
    for (let t = 0; t < J.length; t += 3) {
      const v = [J[t], J[t + 1], J[t + 2]]
      if (v.some(i => bad[i]) || v.some((i, k) => long(X, i, v[(k + 1) % 3]) > 2.5 * long(made.X, i, v[(k + 1) % 3]) + 0.0005)) continue
      kept.push(...v)
    }
    return {...made, X, J: lumps(kept, bad.length, 0.015, i => side([X[3 * i], X[3 * i + 1], X[3 * i + 2]]))}
  }

  // 4. 덩어리 밖의 면을 지우고, 덩어리의 겉면을 조금 안쪽에 깔아 구멍을 메운다
  function shell({X: NX, J: NJ, C: NC, gone: gone0}, {o, n, cell, F, M}, flip) {
    const INS = 0.0018,
      OUTL = 0.002,
      RAW = F.slice()
    F = even(F, n)
    const val = (G, X) => sample(G, X, {o, n, cell})
    const hk = (x, y, z, s) => (Math.floor(x / s) + 500) * 1e6 + (Math.floor(y / s) + 500) * 1e3 + Math.floor(z / s) + 500,
      near = new Map()
    for (let i = 0; i < NX.length; i += 3) {
      const k = hk(NX[i], NX[i + 1], NX[i + 2], 0.005)
      near.has(k) ? near.get(k).push(i / 3) : near.set(k, [i / 3])
    }
    const nearest = (X, r = 0.005, h = 1) => {
      let d = r,
        b = -1
      for (let x = -h; x <= h; x++)
        for (let y = -h; y <= h; y++)
          for (let z = -h; z <= h; z++)
            for (const i of near.get(hk(X[0] + x * 0.005, X[1] + y * 0.005, X[2] + z * 0.005, 0.005)) ?? []) {
              const e = Math.hypot(NX[3 * i] - X[0], NX[3 * i + 1] - X[1], NX[3 * i + 2] - X[2])
              if (e < d) {
                d = e
                b = i
              }
            }
      return b
    }
    // 1. 면 고르기: 덩어리 밖이면 지우고, 앞·옆 사진에 보이던 면은 새로 잰 면과 겹치지 않는 한 되살린다
    const base = model(),
      views = seenFrom([1, 2, 8, 3, 7]).map(s => {
        const pr = bodyCam(s, 1)
        return {pr, D: draw(base, pr, BW, BH)}
      }),
      gone = Uint8Array.from(gone0),
      cnt = {out: 0, back: 0}
    const eyes = L.cams
    const E3 = [
        ...eyes.map(c => put(pb, c.c)),
        ...[130, 230].map(d => {
          const a = (d * Math.PI) / 180,
            e = 0.63
          return [1.5 * Math.sin(a) * Math.cos(e), 0.3 + 1.5 * Math.sin(e), 1.5 * Math.cos(a) * Math.cos(e)]
        })
      ],
      FACE = 0
    const LOW = 0.195,
      far = p => Math.hypot(p[0], p[1] - 0.32, p[2] - 0.03) > 0.17,
      SK = new Set(['wingR', 'wingL', 'guardR', 'guardL', 'armR', 'armL', 'pack'].map(k => info.keys.indexOf(k)))
    for (let f = 0; f < lab.length; f++) {
      if (SK.has(lab[f])) {
        if ((pos[9 * f + 1] + pos[9 * f + 4] + pos[9 * f + 7]) / 3 < LOW) gone[f] = 0
        continue
      }
      const p = pos.subarray(9 * f, 9 * f + 9)
      if (far(p)) continue
      /* 겉면이 닿지 않는 낮은 곳은 원래 면을 그대로 둔다 */ if ((p[1] + p[4] + p[7]) / 3 < LOW) {
        gone[f] = 0
        continue
      }
      let s = -9,
        all = true
      for (const g of [
        [1 / 3, 1 / 3, 1 / 3],
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1]
      ]) {
        const v = val(
          RAW,
          [0, 1, 2].map(k => g[0] * p[k] + g[1] * p[3 + k] + g[2] * p[6 + k])
        )
        if (v === null) {
          all = false
          break
        }
        s = Math.max(s, v)
      }
      if (!all) continue
      const c0 = [0, 1, 2].map(k => (p[k] + p[3 + k] + p[6 + k]) / 3),
        faces = () => {
          const u = [0, 1, 2].map(k => p[3 + k] - p[k]),
            v = [0, 1, 2].map(k => p[6 + k] - p[k]),
            w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
            l = Math.hypot(...w) || 1
          return E3.some(e => {
            const d = e.map((v, k) => v - c0[k])
            return (d[0] * w[0] + d[1] * w[1] + d[2] * w[2]) / l / Math.hypot(...d) > FACE
          })
        }
      if ((s > OUTL || (p[1] > 0.33 && nearest(c0, 0.0099, 2) >= 0) || nearest(c0, 0.005) >= 0) && faces()) {
        if (!gone[f]) {
          gone[f] = 1
          cnt.out++
        }
        continue
      }
      if (!gone[f]) continue
      const c = [0, 1, 2].map(k => (p[k] + p[3 + k] + p[6 + k]) / 3)
      let vis = false
      for (const {pr, D} of views) {
        const [x, y, d] = pr(c),
          q = Math.round(y) * BW + Math.round(x)
        const a = D.at[q]
        if (a >= 0 && d < D.z[q] + 0.003) {
          const t = [0, 3, 6].map(o => pr([p[o], p[o + 1], p[o + 2]]))
          if ((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) < 0) {
            vis = true
            break
          }
        }
      }
      if (vis && nearest(c, 0.005) < 0) {
        gone[f] = 0
        cnt.back++
      }
    }
    // 2. 덩어리 겉면을 그물로 뽑는다
    const P = [],
      I = [],
      vi = new Int32Array(F.length).fill(-1),
      idq = (x, y, z) => (z * n[1] + y) * n[0] + x,
      LV = -INS
    for (let z = 0; z < n[2] - 1; z++)
      for (let y = 0; y < n[1] - 1; y++)
        for (let x = 0; x < n[0] - 1; x++) {
          const v = []
          for (let c = 0; c < 8; c++) v.push(F[idq(x + (c & 1), y + ((c >> 1) & 1), z + (c >> 2))] - LV)
          let m = 0,
            s = [0, 0, 0]
          for (const [a, b] of [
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
          ])
            if (v[a] < 0 !== v[b] < 0) {
              const t = v[a] / (v[a] - v[b])
              m++
              for (let k = 0; k < 3; k++) s[k] += ((a >> k) & 1) * (1 - t) + ((b >> k) & 1) * t
            }
          if (m) {
            vi[idq(x, y, z)] = P.length / 3
            ;[x, y, z].forEach((g, k) => P.push(o[k] + (g + 0.5 + s[k] / m) * cell))
          }
        }
    const st = [1, n[0], n[0] * n[1]]
    for (let z = 1; z < n[2] - 1; z++)
      for (let y = 1; y < n[1] - 1; y++)
        for (let x = 1; x < n[0] - 1; x++) {
          const q = idq(x, y, z)
          for (let k = 0; k < 3; k++) {
            const a = F[q] < LV,
              b = F[q + st[k]] < LV
            if (a === b) continue
            const u = st[(k + 1) % 3],
              w = st[(k + 2) % 3],
              c = [vi[q - u - w], vi[q - w], vi[q], vi[q - u]]
            if (c.some(v => v < 0)) continue
            a ? I.push(c[0], c[1], c[2], c[0], c[2], c[3]) : I.push(c[0], c[2], c[1], c[0], c[3], c[2])
          }
        }
    // 3. 머리와 가슴 둘레만. 날개와 어깨 쪽은 몸 모형에 맡긴다
    const lg = new Map()
    for (let f = 0; f < lab.length; f++) {
      const c = [0, 1, 2].map(k => (pos[9 * f + k] + pos[9 * f + 3 + k] + pos[9 * f + 6 + k]) / 3)
      if (Math.hypot(c[0], c[1] - 0.32, c[2] - 0.03) > 0.3) continue
      const k = hk(...c, 0.012)
      lg.has(k) ? lg.get(k).push([c, lab[f]]) : lg.set(k, [[c, lab[f]]])
    }
    const own = i => {
      const X = [P[3 * i], P[3 * i + 1], P[3 * i + 2]]
      if (nearest(X, 0.005) >= 0) return true
      // 머리를 가려냈으면 어깨의 겉면도 믿을 만하다. 빠진 어깨까지 넓게 메운다
      const wide = M && X[2] > -0.07 && X[1] > 0.19 && X[1] < info.low + 0.02 && Math.abs(X[0] + 0.001) < (X[1] > info.low - 0.01 ? 0.07 : 0.08)
      if (!wide && (X[2] < -0.055 || X[1] < 0.19 || Math.abs(X[0] + 0.001) > (X[1] > 0.25 ? 0.062 : 0.085))) return false
      let d = 9,
        l = -1
      for (let x = -1; x < 2; x++)
        for (let y = -1; y < 2; y++)
          for (let z = -1; z < 2; z++)
            for (const [c, b] of lg.get(hk(X[0] + x * 0.012, X[1] + y * 0.012, X[2] + z * 0.012, 0.012)) ?? []) {
              const e = Math.hypot(c[0] - X[0], c[1] - X[1], c[2] - X[2])
              if (e < d) {
                d = e
                l = b
              }
            }
      return l === H || l === CH || (l < 0 && Math.abs(X[0]) < 0.06) || wide
    }
    const ok = Uint8Array.from({length: P.length / 3}, (_, i) => (own(i) ? 1 : 0))
    let J = []
    for (let t = 0; t < I.length; t += 3) if (ok[I[t]] && ok[I[t + 1]] && ok[I[t + 2]]) J.push(I[t], I[t + 1], I[t + 2])
    {
      const pa = Int32Array.from(ok, (_, i) => i),
        fd = x => {
          while (pa[x] !== x) x = pa[x] = pa[pa[x]]
          return x
        },
        c = new Map()
      for (let t = 0; t < J.length; t += 3) {
        pa[fd(J[t])] = fd(J[t + 1])
        pa[fd(J[t + 1])] = fd(J[t + 2])
      }
      for (let t = 0; t < J.length; t += 3) c.set(fd(J[t]), (c.get(fd(J[t])) ?? 0) + 1)
      J = J.filter(v => c.get(fd(v)) > (0.03 * J.length) / 3)
    }
    // 4. 색: 겉면의 꼭짓점을 잘 보이는 사진에 비춘다
    const m = P.length / 3,
      nm = new Float32Array(3 * m)
    for (let t = 0; t < J.length; t += 3) {
      const [a, b, c] = [3 * J[t], 3 * J[t + 1], 3 * J[t + 2]],
        u = [0, 1, 2].map(k => P[b + k] - P[a + k]),
        v = [0, 1, 2].map(k => P[c + k] - P[a + k]),
        w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      for (const i of [a, b, c]) for (let k = 0; k < 3; k++) nm[i + k] += w[k]
    }
    {
      let s = 0,
        c = 0
      for (const i of new Set(J)) {
        const l = Math.hypot(nm[3 * i], nm[3 * i + 1], nm[3 * i + 2]) || 1,
          X = [0, 1, 2].map(k => P[3 * i + k]),
          p = val(
            F,
            X.map((v, k) => v + (0.003 * nm[3 * i + k]) / l)
          ),
          q = val(F, X)
        if (p === null || q === null) continue
        c++
        s += p > q
      }
      if (s < c / 2) throw Error('겉면이 뒤집혔다')
    }
    const flat = {
        P: Float32Array.from(J.flatMap(i => [P[3 * i], P[3 * i + 1], P[3 * i + 2]])),
        id: new Int16Array(J.length / 3).fill(CH),
        one: new Uint8Array(J.length / 3).fill(1)
      },
      M0 = model({gone: gone0, X: NX, J: NJ}),
      all = {
        P: new Float32Array(flat.P.length + M0.P.length),
        id: new Int16Array(flat.id.length + M0.id.length),
        one: new Uint8Array(flat.id.length + M0.id.length)
      }
    all.P.set(flat.P)
    all.P.set(M0.P, flat.P.length)
    all.id.set(flat.id)
    all.id.set(M0.id, flat.id.length)
    all.one.set(flat.one)
    all.one.set(M0.one, flat.one.length)
    const cams = []
    for (const s of seenFrom([1, 2, 8, 3, 7])) {
      const pr = bodyCam(s, 1),
        B = view.get(s).rgb
      cams.push({
        pr,
        w: BW,
        h: BH,
        D: draw(all, pr, BW, BH),
        pick: (x, y) => {
          x = Math.round(x)
          y = Math.round(y)
          if (x < 0 || y < 0 || x >= BW || y >= BH) return null
          const q = 3 * (y * BW + x)
          return [B[q], B[q + 1], B[q + 2]]
        },
        front: 1,
        g: [1, 1, 1],
        fg: (x, y) => {
          const X = x / 2,
            Y = y / 2
          for (let j = -7; j < 8; j += 7) for (let i = -7; i < 8; i += 7) if (!masked(s, Math.round(Y + j) * vw + Math.round(X + i))) return false
          return true
        }
      })
    }
    const fore = cams.length
    for (let i = 0; i < 4; i++) {
      const pr = backCam(i),
        d = back.photos[i],
        w = back.width,
        h = back.height,
        c = eyes[i]
      cams.push({
        pr,
        w: W,
        h: W,
        D: draw(all, pr, W, W),
        pick: (x, y) => {
          const X = Math.round(c.x0 + (x + 0.5) / c.s),
            Y = Math.round(c.y0 + (y + 0.5) / c.s)
          return X < 0 || Y < 0 || X >= w || Y >= h ? null : [d[3 * (Y * w + X)], d[3 * (Y * w + X) + 1], d[3 * (Y * w + X) + 2]]
        },
        g: [1, 1, 1],
        fg: (x, y) => {
          for (const [a, b] of [
            [0, 0],
            [12, 0],
            [-12, 0],
            [0, 12],
            [0, -12]
          ])
            if (photoBg(i, Math.round(x + a), Math.round(y + b)) !== 0) return false
          return true
        }
      })
    }
    // 뒤 사진의 색조는 이미 맞춰 둔 새 면의 색에서 잰다
    {
      const c = cams[fore],
        r = [[], [], []]
      for (let i = 0; i < NX.length / 3; i += 37) {
        const [x, y, d] = c.pr([NX[3 * i], NX[3 * i + 1], NX[3 * i + 2]]),
          q = Math.round(y) * W + Math.round(x)
        if (x < 1 || y < 1 || x > W - 2 || y > W - 2 || d > c.D.z[q] + 0.002) continue
        const e = c.pick(x, y)
        if (e && e[0] + e[1] + e[2] > 300 && NC[4 * i] < 250) e.forEach((v, k) => r[k].push(NC[4 * i + k] / v))
      }
      const g = r.map(v => v.sort((a, b) => a - b)[v.length >> 1])
      for (let i = fore; i < fore + 4; i++) cams[i].g = g
    }
    const C = new Uint8Array(4 * m),
      got = new Uint8Array(m)
    for (const i of new Set(J)) {
      const X = [P[3 * i], P[3 * i + 1], P[3 * i + 2]],
        l = Math.hypot(nm[3 * i], nm[3 * i + 1], nm[3 * i + 2]) || 1,
        N = [nm[3 * i] / l, nm[3 * i + 1] / l, nm[3 * i + 2] / l],
        s = [0, 0, 0]
      let w = 0
      if (N[2] < 0.2) {
        const j = nearest(X, 0.0049)
        if (j >= 0) {
          C.set(NC.subarray(4 * j, 4 * j + 4), 4 * i)
          got[i] = 1
          continue
        }
      }
      for (const c of cams) {
        const a = c.pr(X),
          b = c.pr(X.map((v, k) => v + 0.002 * N[k]))
        if (a[0] < 1 || a[1] < 1 || a[0] > c.w - 2 || a[1] > c.h - 2) continue
        const q = Math.round(a[1]) * c.w + Math.round(a[0])
        /* 카메라 쪽을 보는 정도 */ const un = c.front ? 1 : 1 / Math.exp(0),
          co =
            (a[2] - b[2]) /
            0.002 /
            (c.sc ??= (() => {
              const h = 1e-3
              let m = 0
              for (let k = 0; k < 3; k++) m += ((c.pr(X.map((v, j) => v + (j === k ? h : 0)))[2] - a[2]) / h) ** 2
              return Math.sqrt(m)
            })())
        if (co < 0.15 || !c.fg(a[0], a[1]) || a[2] > c.D.z[q] + 0.006 * c.sc) continue
        const e = c.pick(a[0], a[1])
        if (!e) continue
        const t = co ** 4
        w += t
        for (let k = 0; k < 3; k++) s[k] += t * Math.min(255, e[k] * c.g[k])
      }
      if (w) {
        for (let k = 0; k < 3; k++) C[4 * i + k] = s[k] / w
        got[i] = 1
      }
      C[4 * i + 3] = 255
    }
    const ed = new Map()
    for (let t = 0; t < J.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = J[t + k],
          b = J[t + ((k + 1) % 3)]
        ;(ed.get(a) ?? ed.set(a, []).get(a)).push(b)
      }
    let miss = [...ed.keys()].filter(i => !got[i])
    const m0 = miss.length
    for (let it = 0; it < 200 && miss.length; it++) {
      const up = []
      for (const i of miss) {
        const g = ed.get(i).filter(j => got[j])
        if (g.length) up.push([i, [0, 1, 2].map(k => g.reduce((a, j) => a + C[4 * j + k], 0) / g.length)])
      }
      if (!up.length) break
      for (const [i, c] of up) {
        C.set(c, 4 * i)
        got[i] = 1
      }
      miss = miss.filter(i => !got[i])
    }
    // 반대쪽은 흰데 이쪽만 어두운 자리는 그늘이나 틈에서 온 색이다. 반대쪽 색을 쓴다
    {
      const G = new Map(),
        kk = X => hk(...X, 0.006),
        V = [...new Set(J)],
        W = C.slice()
      for (const i of V) {
        const k = kk([P[3 * i], P[3 * i + 1], P[3 * i + 2]])
        G.has(k) ? G.get(k).push(i) : G.set(k, [i])
      }
      let k2 = 0
      for (const i of V) {
        const X = [P[3 * i], P[3 * i + 1], P[3 * i + 2]]
        if (X[1] < 0.262 || Math.abs(X[0]) > 0.07 || X[2] < -0.06) continue
        const Y = flip(X)
        let d = 0.006,
          b = -1
        for (let x = -1; x < 2; x++)
          for (let y = -1; y < 2; y++)
            for (let z = -1; z < 2; z++)
              for (const j of G.get(kk([Y[0] + x * 0.006, Y[1] + y * 0.006, Y[2] + z * 0.006])) ?? []) {
                const e = Math.hypot(P[3 * j] - Y[0], P[3 * j + 1] - Y[1], P[3 * j + 2] - Y[2])
                if (e < d) {
                  d = e
                  b = j
                }
              }
        if (b < 0) continue
        const l = j => W[4 * j] + W[4 * j + 1] + W[4 * j + 2]
        if (l(b) > l(i) + 90) {
          for (let c = 0; c < 3; c++) C[4 * i + c] = W[4 * b + c]
          k2++
        }
      }
    }
    // 묶기
    const id = new Int32Array(m).fill(-1),
      X2 = [],
      C2 = [],
      J2 = []
    for (const i of J) {
      if (id[i] < 0) {
        id[i] = X2.length / 3
        X2.push(P[3 * i], P[3 * i + 1], P[3 * i + 2])
        C2.push(C[4 * i], C[4 * i + 1], C[4 * i + 2], 255)
      }
      J2.push(id[i] + NX.length / 3)
    }
    const cat = (T, a, b) => {
      const r = new T(a.length + b.length)
      r.set(a)
      r.set(b, a.length)
      return r
    }
    // 5. 홀로 남은 작은 조각 지우기
    {
      const mp = new Map(),
        pa = [],
        fd = x => {
          while (pa[x] !== x) x = pa[x] = pa[pa[x]]
          return x
        },
        R = []
      for (let f = 0; f < lab.length; f++) {
        if (gone[f] || (lab[f] !== H && lab[f] !== CH)) continue
        const v = [0, 3, 6].map(e => {
          const k = [0, 1, 2].map(j => Math.round(pos[9 * f + e + j] * 2e4)).join()
          let i = mp.get(k)
          if (i === undefined) {
            i = pa.length
            pa.push(i)
            mp.set(k, i)
          }
          return i
        })
        R.push([f, v])
        pa[fd(v[0])] = fd(v[1])
        pa[fd(v[1])] = fd(v[2])
      }
      const ar = new Map()
      for (const [f, v] of R) {
        const p = pos.subarray(9 * f, 9 * f + 9),
          u = [0, 1, 2].map(k => p[3 + k] - p[k]),
          w = [0, 1, 2].map(k => p[6 + k] - p[k]),
          r = fd(v[0])
        ar.set(r, (ar.get(r) ?? 0) + Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2)
      }
      cnt.small = 0
      for (const [f, v] of R)
        if (ar.get(fd(v[0])) < 0.0025 && !far(pos.subarray(9 * f, 9 * f + 3))) {
          gone[f] = 1
          cnt.small++
        }
    }
    return {X: cat(Float32Array, NX, X2), J: cat(Uint32Array, NJ, J2), C: cat(Uint8Array, NC, C2), gone}
  }

  // 5. 머리 아래의 등판은 원래 몸 모형이 더 깔끔할 때가 많다. 가까이 찍은 사진의 색과 견주어 원래 면이 크게 틀리지 않으면 그대로 둔다
  function plate({X, J, C, gone}) {
    const mid = (A, a, b, c) => [0, 1, 2].map(k => (A[a + k] + A[b + k] + A[c + k]) / 3),
      old = f => mid(pos, 9 * f, 9 * f + 3, 9 * f + 6),
      up = [],
      down = []
    for (let t = 0; t < J.length; t += 3) (above(mid(X, 3 * J[t], 3 * J[t + 1], 3 * J[t + 2]), info.low) ? up : down).push(J[t], J[t + 1], J[t + 2])
    const still = gone.slice(),
      crown = model({gone: new Uint8Array(gone.length).fill(1), X, J: up}),
      D = LW.cams.map(c => draw(crown, X => proj(c, inv(X)), W, W))
    const clear = (c, i, x, y) => {
      const u = Math.round((c.x0 + (x + 0.5) / c.s) / 2),
        v = Math.round((c.y0 + (y + 0.5) / c.s) / 2)
      if (u < 4 || v < 4 || u > mw - 5 || v > mh - 5) return false
      for (let a = -4; a < 5; a += 4) for (let b = -4; b < 5; b += 4) if (mk[i][(v + a) * mw + u + b]) return false
      return true
    }
    // 새 머리를 가리거나 사진에서 배경인 곳에 뜬 면은 되살리지 않는다
    for (let f = 0; f < gone.length; f++) {
      if (!gone[f] || inHead(old(f), info.low)) continue
      const q = inv(old(f))
      if (
        !LW.cams.some((c, i) => {
          const [x, y, d] = proj(c, q).map((v, k) => (k < 2 ? Math.round(v) : v))
          if (x < 0 || y < 0 || x >= W || y >= W) return false
          return (D[i].at[y * W + x] >= 0 && d < D[i].z[y * W + x]) || clear(c, i, x, y)
        })
      )
        still[f] = 0
    }
    const all = model(),
      rears = seenFrom([5, 4, 6]).map(s => ({...view.get(s), pr: bodyCam(s, 1), D: draw({...all, one: new Uint8Array(all.one.length)}, bodyCam(s), vw, vh)})),
      paint = new Map(),
      colour = f => {
        if (paint.has(f)) return paint.get(f)
        const c = old(f),
          u = [0, 1, 2].map(k => pos[9 * f + 3 + k] - pos[9 * f + k]),
          v = [0, 1, 2].map(k => pos[9 * f + 6 + k] - pos[9 * f + k]),
          m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        let best = 0.1,
          out = null
        for (const {eye, rgb, pr, D} of rears) {
          const e = eye.map((a, k) => a - c[k]),
            d = (e[0] * m[0] + e[1] * m[1] + e[2] * m[2]) / (Math.hypot(...m) * Math.hypot(...e) + 1e-12)
          if (d < best) continue
          const [x, y, z] = pr(c),
            q = Math.round(y / 2) * vw + Math.round(x / 2)
          if (!(z < D.z[q] + 0.006)) continue
          best = d
          const o = 3 * (Math.round(y) * BW + Math.round(x))
          out = [rgb[o], rgb[o + 1], rgb[o + 2]]
        }
        paint.set(f, out)
        return out
      }
    rejoin(pos, gone, still, f => !!colour(f))
    const A = model({gone, X, J}),
      B = model({gone: still, X, J: up}),
      kept = f => f >= B.src.length,
      tone = c => {
        const s = c[0] + c[1] + c[2] + 30
        return c.map(v => v / s)
      }
    const need = new Uint8Array(X.length / 3)
    let n = 0,
      miss = 0,
      off = 0,
      dark = 0
    LW.cams.forEach((c, i) => {
      const P = draw(A, X => proj(c, inv(X)), W, W),
        Q = draw(B, X => proj(c, inv(X)), W, W)
      for (let y = 0; y < W; y++)
        for (let x = 0; x < W; x++) {
          const q = y * W + x,
            f = P.at[q]
          if (f < A.src.length || above(cen(A, f), info.low)) continue
          // 원래 면이 없어 뚫려 보이는 목 둘레는 새 면으로 막는다
          if (Q.at[q] < 0 || Q.z[q] - P.z[q] > 0.04 / sc) for (let k = 0; k < 3; k++) need[J[3 * (f - A.src.length) + k]] = 1
          if ((x | y) & 1) continue
          const u = Math.round(c.x0 + (x + 0.5) / c.s),
            v = Math.round(c.y0 + (y + 0.5) / c.s)
          if (u < 0 || v < 0 || u >= 2 * mw || v >= 2 * mh || !mk[i][(v >> 1) * mw + (u >> 1)]) continue
          n++
          const g = Q.at[q]
          if (g < 0 || kept(g)) {
            if (g < 0) miss++
            continue
          }
          const a = colour(B.src[g])
          if (!a) continue
          const o = 3 * (v * 2 * mw + u),
            b = [0, 1, 2].map(k => back.photos[i][o + k] * info.gain[k]),
            ta = tone(a),
            tb = tone(b)
          if (Math.hypot(...ta.map((v, k) => v - tb[k])) > 0.2) off++
          if (Math.abs(Math.log((a[0] + a[1] + a[2] + 30) / (b[0] + b[1] + b[2] + 30))) > 0.9) dark++
        }
    })
    return {miss: miss / n, off: off / n, dark: dark / n, still, up: up.concat(down.filter((_, t) => [0, 1, 2].some(k => need[down[t - (t % 3) + k]])))}
  }

  const first = carve(mirror(assemble()), stray),
    flip = first.even ? flipper(first.plane) : p => p,
    heads = crowns(first),
    block = solid(flip, heads),
    full = shell(heads ? trust(first, block) : first, block, flip),
    {X, J, C} = lean(full, want),
    done = {X, J, C, gone: full.gone, low: info.low}
  const {still, up, ...fact} = plate(done)
  // 색이 다르거나 밝기가 크게 다르면 원래 등판에 머리 같은 엉뚱한 것이 찍혀 있다
  if (fact.off < 0.3 && fact.dark < 0.1) Object.assign(done, {gone: still, J: Uint32Array.from(up)})
  // 여러 사진의 색을 섞은 것이라 가려진 자리의 색이 얼룩으로 남는다. 완성된 모양을 보고 다시 칠한다
  {
    const whole = model(done)
    done.C = repaint(
      done,
      LW.cams.map((c, i) => {
        const at = X => proj(c, inv(X)),
          p = back.photos[i]
        return {
          eye: put(pb, c.c),
          at,
          depth: draw(whole, at, W, W).z,
          w: W,
          h: W,
          scale: 1 / sc,
          edge: 5,
          pick: (x, y) => {
            const u = Math.round(c.x0 + (x + 0.5) / c.s),
              v = Math.round(c.y0 + (y + 0.5) / c.s)
            if (u < 2 || v < 2 || u > back.width - 3 || v > back.height - 3 || photoBg(i, x, y, c, 6) !== 0) return null
            const q = 3 * (v * back.width + u)
            return [0, 1, 2].map(k => p[q + k] * info.gain[k])
          }
        }
      }),
      // 머리 위쪽은 대체로 맞으므로, 뒤에 있는 날개처럼 아주 다른 색은 받지 않는다
      p => p[1] < info.low + 0.02
    )
  }
  Object.assign(
    done,
    horns(done, {
      ...back,
      cams: L.cams,
      inv,
      eyes: L.cams.map(c => put(pb, c.c)),
      gain: info.gain,
      pos,
      mine: f => lab[f] === H || lab[f] === CH
    })
  )
  return {...done, back: fact, score: score(model(done)), before: score(model()), plane: first.plane, gain: info.gain, mirror: info.mirror}
}
