// 다 만든 모양을 사진이 찍힌 자리에서 다시 보고, 그 자리에서 정말 보이는 점에만 사진의 색을 입힌다.
// 앞에 다른 것이 가리는 가장자리에서는 가리는 쪽의 색이 묻어 나오므로 쓰지 않고, 둘레의 색을 잇는다.

// views: {eye, at(X) → [x, y, 깊이], depth, w, h, scale(길이에 곱하면 깊이), edge(가장자리로 볼 칸 수), pick(x, y) → 색이나 null}
// free(점)이 참이면 어떤 색이든 받고, 아니면 원래 색과 비슷한 색만 받는다.
const tone = (c, o) => {
  const s = c[o] + c[o + 1] + c[o + 2] + 30
  return [c[o] / s, c[o + 1] / s, c[o + 2] / s]
}

export function repaint({X, J, C}, views, free, {slack = 0.004, sharp = 6} = {}) {
  const n = X.length / 3,
    N = new Float64Array(3 * n),
    used = new Uint8Array(n),
    out = Uint8Array.from(C),
    got = new Uint8Array(n)
  for (let t = 0; t < J.length; t += 3) {
    const [a, b, c] = [3 * J[t], 3 * J[t + 1], 3 * J[t + 2]],
      u = [X[b] - X[a], X[b + 1] - X[a + 1], X[b + 2] - X[a + 2]],
      v = [X[c] - X[a], X[c + 1] - X[a + 1], X[c + 2] - X[a + 2]],
      m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    for (const i of [a, b, c]) {
      used[i / 3] = 1
      for (let k = 0; k < 3; k++) N[i + k] += m[k]
    }
  }
  const zone = []
  for (let i = 0; i < n; i++) if (used[i]) zone.push(i)
  for (const i of zone) {
    const p = [X[3 * i], X[3 * i + 1], X[3 * i + 2]],
      l = Math.hypot(N[3 * i], N[3 * i + 1], N[3 * i + 2]) || 1,
      s = [0, 0, 0],
      any = free(p),
      was = tone(C, 4 * i)
    let w = 0
    if (!any) got[i] = 1
    for (const v of views) {
      const e = v.eye.map((t, k) => t - p[k]),
        co = (e[0] * N[3 * i] + e[1] * N[3 * i + 1] + e[2] * N[3 * i + 2]) / l / Math.hypot(...e)
      if (co < 0.12) continue
      const [x, y, d] = v.at(p),
        x0 = Math.round(x),
        y0 = Math.round(y),
        r = v.edge
      if (x0 < r || y0 < r || x0 >= v.w - r || y0 >= v.h - r) continue
      let clear = d < v.depth[y0 * v.w + x0] + slack * v.scale
      for (let a = -r; a <= r && clear; a += r) for (let b = -r; b <= r; b += r) if (v.depth[(y0 + a) * v.w + x0 + b] < d - 3 * slack * v.scale) clear = false
      if (!clear) continue
      const c = v.pick(x, y)
      if (!c || (!any && Math.hypot(...tone(c, 0).map((t, k) => t - was[k])) > 0.1)) continue
      const t = co ** sharp
      w += t
      for (let k = 0; k < 3; k++) s[k] += t * c[k]
    }
    if (!w) continue
    for (let k = 0; k < 3; k++) out[4 * i + k] = Math.min(255, s[k] / w)
    got[i] = 1
  }
  // 색을 얻지 못한 점은 가까운 점의 색을 잇는다
  const near = new Map(zone.filter(i => !got[i]).map(i => [i, []]))
  for (let t = 0; t < J.length; t += 3) for (let k = 0; k < 3; k++) for (let j = 1; j < 3; j++) near.get(J[t + k])?.push(J[t + ((k + j) % 3)])
  for (let it = 0; it < 12 && near.size; it++) {
    const up = []
    for (const [i, list] of near) {
      const g = list.filter(j => got[j])
      if (g.length) up.push([i, [0, 1, 2].map(k => g.reduce((a, j) => a + out[4 * j + k], 0) / g.length)])
    }
    if (!up.length) break
    for (const [i, c] of up) {
      out.set(c, 4 * i)
      got[i] = 1
      near.delete(i)
    }
  }
  return out
}
