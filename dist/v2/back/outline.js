// 머리를 가까이서 찍으면 초점이 흐린 날개와 어깨를 배경 분리 AI가 배경으로 지운다.
// AI가 기체로 본 색과 배경으로 본 색을 사진마다 견주어, 기체에 더 흔한 색이면서 기체와 이어진 곳을 되돌린다.
const step = 12,
  side = Math.ceil(256 / step),
  cells = side ** 3
const spread = a => {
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
export function outline({rgba, width: w, height: h}, mask, {lean = 0.15, edge = 0.35, rounds = 3} = {}) {
  const n = w * h,
    cell = new Uint16Array(n)
  // 무늬와 잡음이 작은 섬으로 남지 않게 둘레 아홉 화소를 평균한다.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = [0, 0, 0]
      let m = 0
      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const u = x + i,
            v = y + j
          if (u < 0 || v < 0 || u >= w || v >= h) continue
          const q = 4 * (v * w + u)
          c[0] += rgba[q]
          c[1] += rgba[q + 1]
          c[2] += rgba[q + 2]
          m++
        }
      cell[y * w + x] = (((c[0] / m / step) | 0) * side + ((c[1] / m / step) | 0)) * side + ((c[2] / m / step) | 0)
    }
  const first = Uint8Array.from(mask, v => (v ? 1 : 0))
  let out = first
  for (let turn = 0; turn < rounds; turn++) {
    let own = new Float64Array(cells),
      other = new Float64Array(cells),
      a = 0,
      b = 0
    for (let q = 0; q < n; q++)
      if (out[q]) {
        own[cell[q]]++
        a++
      } else {
        other[cell[q]]++
        b++
      }
    if (a < 0.01 * n || b < 0.05 * n) return first
    own = spread(own)
    other = spread(other)
    const body = new Uint8Array(cells)
    for (let i = 0; i < cells; i++) body[i] = own[i] / a > (lean * other[i]) / b ? 1 : 0
    const next = first.slice(),
      todo = []
    for (let q = 0; q < n; q++) if (next[q]) todo.push(q)
    while (todo.length) {
      const q = todo.pop(),
        x = q % w
      for (const p of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w])
        if (p >= 0 && p < n && !next[p] && body[cell[p]]) {
          next[p] = 1
          todo.push(p)
        }
    }
    // 배경이 기체와 같은 색이면 위쪽 가장자리까지 번진다. 그때는 AI의 윤곽을 그대로 쓴다.
    let top = 0
    for (let x = 0; x < w; x++) top += next[x]
    if (top > edge * w) return first
    out = next
  }
  return out
}
