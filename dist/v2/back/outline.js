// 머리를 가까이서 찍으면 배경 분리 AI가 머리만 남기거나 초점이 흐린 날개를 지운다.
// 몸 사진에서 이미 아는 기체의 색과 사진 위쪽에 보이는 배경의 색을 견주어 기체 전체를 다시 가른다.
// 네 사진은 같은 자리에서 찍으므로 색은 함께 센다.
const step = 12,
  side = Math.ceil(256 / step),
  cells = side ** 3
const spread = (a, times = 1) => {
  for (let t = 0; t < times; t++)
    for (const d of [1, side, side * side]) {
      const o = new Float64Array(cells)
      for (let i = 0; i < cells; i++) {
        const k = ((i / d) | 0) % side
        o[i] = 0.5 * a[i] + 0.25 * (k ? a[i - d] : a[i]) + 0.25 * (k < side - 1 ? a[i + d] : a[i])
      }
      a = o
    }
  return a
}
const share = a => {
  let s = 0
  for (const v of a) s += v
  return s ? a.map(v => v / s) : a
}
const bin = (r, g, b) => (((r / step) | 0) * side + ((g / step) | 0)) * side + ((b / step) | 0)
function blur(a, w, h, r) {
  const o = new Float32Array(a.length),
    t = new Float32Array(a.length)
  for (let y = 0; y < h; y++) {
    let s = 0,
      c = 0
    for (let x = -r; x < w; x++) {
      if (x + r < w) {
        s += a[y * w + x + r]
        c++
      }
      if (x - r - 1 >= 0) {
        s -= a[y * w + x - r - 1]
        c--
      }
      if (x >= 0) t[y * w + x] = s / c
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0,
      c = 0
    for (let y = -r; y < h; y++) {
      if (y + r < h) {
        s += t[(y + r) * w + x]
        c++
      }
      if (y - r - 1 >= 0) {
        s -= t[(y - r - 1) * w + x]
        c--
      }
      if (y >= 0) o[y * w + x] = s / c
    }
  }
  return o
}
// 몸 사진에서 본 색을 밝기와 채도가 달라진 모습까지 넓힌다
function robot(palette) {
  const seen = new Float64Array(cells),
    o = new Float64Array(cells)
  for (let i = 0; i < palette.length; i += 3) seen[bin(palette[i], palette[i + 1], palette[i + 2])]++
  for (let i = 0; i < cells; i++)
    if (seen[i]) {
      const p = [(i / side / side) | 0, ((i / side) | 0) % side, i % side].map(v => (v + 0.5) * step),
        m = (p[0] + p[1] + p[2]) / 3
      for (const k of [0.55, 0.75, 1, 1.3, 1.7])
        for (const s of [0.8, 1, 1.3, 1.7]) o[bin(...p.map(v => Math.max(0, Math.min(255, k * (m + s * (v - m))))))] += seen[i]
    }
  return share(spread(o, 4))
}
export function outlines(photos, masks, palette, {k: K = 0.1, turns = 5} = {}) {
  const {width: w, height: h} = photos[0],
    n = w * h,
    known = robot(palette),
    near = (q, f) => {
      const x = q % w
      if (x) f(q - 1)
      if (x < w - 1) f(q + 1)
      if (q >= w) f(q - w)
      if (q < n - w) f(q + w)
    }
  const cell = photos.map(({rgba}) => {
    const c = [0, 1, 2].map(k =>
        blur(
          Float32Array.from({length: n}, (_, q) => rgba[4 * q + k]),
          w,
          h,
          1
        )
      ),
      o = new Uint16Array(n)
    for (let q = 0; q < n; q++) o[q] = bin(c[0][q], c[1][q], c[2][q])
    return o
  })
  const sure = new Float64Array(cells),
    tops = masks.map(() => new Float64Array(cells))
  masks.forEach((m, i) => {
    for (let q = 0; q < n; q++)
      if (m[q]) sure[cell[i][q]]++
      else if (q < 0.2 * n) tops[i][cell[i][q]]++
  })
  // 날개는 한두 장에서만 위쪽에 걸린다. 여러 장의 위쪽에 함께 있는 색을 배경으로 본다
  const each = tops.map(a => share(spread(a, 3))),
    top = new Float64Array(cells)
  for (let i = 0; i < cells; i++) {
    const v = each.map(a => a[i]).sort((a, b) => a - b)
    top[i] = (v[1] + v[2]) / 2
  }
  const ai = share(spread(sure, 2)),
    doubt = b => share(b.map((v, i) => v * (v / (v + K * (known[i] + 0.3 * ai[i]) + 1e-12)) ** 2))
  let F = known.map((v, i) => 0.5 * v + 0.5 * ai[i]),
    B = doubt(share(top)),
    out
  for (let turn = 0; turn < turns; turn++) {
    const L = Float32Array.from(F, (v, i) => Math.max(-3, Math.min(3, Math.log((v + 2e-6) / (B[i] + 2e-6)))))
    out = masks.map((mask, i) => {
      let s = new Float32Array(n)
      for (let q = 0; q < n; q++) s[q] = L[cell[i][q]] + (mask[q] ? 2 : 0) - 0.3
      s = blur(blur(s, w, h, 2), w, h, 2)
      const next = new Uint8Array(n),
        todo = []
      for (let q = 0; q < n; q++)
        if (mask[q] && s[q] > 0) {
          next[q] = 1
          todo.push(q)
        }
      while (todo.length)
        near(todo.pop(), p => {
          if (!next[p] && s[p] > 0) {
            next[p] = 1
            todo.push(p)
          }
        })
      // 머리와 떨어져 보이는 날개도 넉넉히 크고 색이 뚜렷하면 기체다
      const met = next.slice()
      for (let q = 0; q < n; q++)
        if (!met[q] && s[q] > 0) {
          const l = [q]
          let sum = 0
          let high = 0
          met[q] = 1
          for (let i = 0; i < l.length; i++) {
            sum += s[l[i]]
            if (l[i] < 0.2 * n) high++
            near(l[i], p => {
              if (!met[p] && s[p] > 0) {
                met[p] = 1
                l.push(p)
              }
            })
          }
          if (l.length > 0.0004 * n && sum / l.length > 1.6 && high < 0.1 * l.length) for (const a of l) next[a] = 1
        }
      // 기체에 둘러싸인 작은 구멍을 메운다
      const seen = new Uint8Array(n)
      for (let q = 0; q < n; q++)
        if (!next[q] && !seen[q]) {
          const l = [q]
          seen[q] = 1
          for (let i = 0; i < l.length; i++)
            near(l[i], p => {
              if (!next[p] && !seen[p]) {
                seen[p] = 1
                l.push(p)
              }
            })
          if (l.length < 0.01 * n) for (const a of l) next[a] = 1
        }
      return next
    })
    const f = new Float64Array(cells),
      b = new Float64Array(cells)
    out.forEach((m, i) => {
      for (let q = 0; q < n; q++) (m[q] ? f : b)[cell[i][q]]++
    })
    F = share(spread(f, 2)).map((v, i) => 0.75 * v + 0.25 * known[i])
    const b1 = share(spread(b, 2))
    B = doubt(share(b1.map((v, i) => Math.min(v, 3 * top[i]))))
  }
  return out
}
