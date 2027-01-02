// 사진마다 머리가 찍힌 자리를 색으로 가려낸다. 매끈한 어깨는 깊이를 거의 재지 못해 머리의 깊이가 옆으로 번지므로,
// 어디까지가 머리인지 따로 알아야 목 둘레의 가짜 혹을 걷어 낼 수 있다.
import {W, N} from './depth.js'

// 그늘진 곳도 같은 색으로 보도록 밝기는 빼고 색조만 나눈다
const SIDE = 24,
  bin = (r, g, b) => {
    const s = r + g + b + 30,
      q = v => Math.max(0, Math.min(SIDE - 1, Math.round((v - 1 / 3) * 50 + SIDE / 2)))
    return q((r + 10) / s) * SIDE + q((g + 10) / s)
  },
  blur = h => {
    for (const d of [1, SIDE])
      h = h.map((v, i) => {
        const k = ((i / d) | 0) % SIDE
        return 0.5 * v + 0.25 * (k ? h[i - d] : v) + 0.25 * (k < SIDE - 1 ? h[i + d] : v)
      })
    return h
  }
// 칸마다 가장 가까운 씨앗까지의 거리
export function far(on, w = W) {
  const h = on.length / w,
    D = new Float32Array(on.length).fill(1e4),
    r = Math.SQRT2
  for (let q = 0; q < on.length; q++) if (on[q]) D[q] = 0
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const q = y * w + x
      if (x) D[q] = Math.min(D[q], D[q - 1] + 1)
      if (y) D[q] = Math.min(D[q], D[q - w] + 1, x ? D[q - w - 1] + r : 1e4, x < w - 1 ? D[q - w + 1] + r : 1e4)
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const q = y * w + x
      if (x < w - 1) D[q] = Math.min(D[q], D[q + 1] + 1)
      if (y < h - 1) D[q] = Math.min(D[q], D[q + w] + 1, x < w - 1 ? D[q + w + 1] + r : 1e4, x ? D[q + w - 1] + r : 1e4)
    }
  return D
}
// colour(x, y) → 색이나 null(사진 밖), robot은 로봇이 찍힌 칸, core는 대체로 머리인 칸.
// 돌려주는 값은 머리인 칸(1)과 아닌 칸(0). 머리와 몸의 색이 비슷해 가릴 수 없으면 null이다.
export function crown(colour, robot, core, {reach = 110} = {}) {
  const C = new Int16Array(N).fill(-1),
    D = far(core),
    lum = new Uint16Array(N)
  let a = new Float64Array(SIDE * SIDE),
    na = 0
  for (let q = 0; q < N; q++) {
    const c = robot[q] ? colour(q % W, (q / W) | 0) : null
    if (!c) continue
    C[q] = bin(...c)
    lum[q] = c[0] + c[1] + c[2]
    if (core[q]) {
      a[C[q]]++
      na++
    }
  }
  if (na < 2000) return null
  a = blur(a)
  const most = Math.max(...a),
    p = Float32Array.from(C, k => (k < 0 ? 0 : a[k] / most))
  // 확실한 머리와 확실한 몸에서 출발해, 색이 덜 바뀌는 쪽부터 번져 나가다 만나는 곳이 경계다
  const on = new Uint8Array(N),
    slot = Array.from({length: 256}, () => [])
  // 경계의 섞인 색을 씨앗으로 쓰지 않도록 둘레 몇 칸이 모두 머리와 다른 색이어야 몸으로 본다
  const main = [],
    glow = []
  for (let k = 0; k < SIDE * SIDE; k++) if (a[k] > 0.25 * most) main.push([(k / SIDE) | 0, k % SIDE])
  for (let q = 0; q < N; q += 5) if (core[q] && p[q] > 0.25) glow.push(lum[q])
  glow.sort((x, y) => x - y)
  const other = Uint8Array.from({length: SIDE * SIDE}, (_, k) => (main.every(([x, y]) => Math.hypot(x - ((k / SIDE) | 0), y - (k % SIDE)) > 6.5) ? 1 : 0)),
    dark = 0.2 * (glow[glow.length >> 1] ?? 0),
    like = far(C.map((k, q) => (k >= 0 && !other[k] && lum[q] > dark ? 1 : 0)))
  let seeds = 0
  for (let q = 0; q < N; q++) {
    if (core[q] && p[q] > 0.25) {
      on[q] = 1
      seeds++
    } else if (C[q] < 0 || D[q] > reach || (D[q] > 4 && like[q] > 3)) on[q] = 2
    if (on[q]) slot[0].push(q)
  }
  if (seeds < 0.6 * na) return null
  const P = new Float32Array(3 * N)
  for (let q = 0; q < N; q++) P.set(C[q] < 0 ? [0, 0, 0] : colour(q % W, (q / W) | 0), 3 * q)
  // 사진의 경계는 몇 칸에 걸쳐 흐리다. 양쪽으로 조금 떨어진 두 칸의 색 차이를 그 칸의 높이로 삼으면, 머리의 가는 홈은 넘고 경계에서는 멈춘다
  const slope = new Uint8Array(N)
  for (let y = 4; y < W - 4; y++)
    for (let x = 4; x < W - 4; x++) {
      const q = 3 * (y * W + x)
      let m = 0
      for (let k = 0; k < 3; k++) for (const d of [4, 4 * W, 3 * W + 3, 3 * W - 3]) m = Math.max(m, Math.abs(P[q + 3 * d + k] - P[q - 3 * d + k]))
      slope[q / 3] = m
    }
  const step = (a, b) => Math.min(255, Math.max(...[0, 1, 2].map(k => Math.abs(P[3 * a + k] - P[3 * b + k]))) | 0)
  for (let s = 0; s < 256; s++)
    while (slot[s].length) {
      const list = slot[s]
      slot[s] = []
      for (const e of list) {
        // 번져 온 칸은 (칸, 부모의 편)을 한 수로 묶어 둔다
        const q = e % N
        if (e >= N) {
          if (on[q]) continue
          on[q] = (e / N) | 0
        }
        const x = q % W
        for (const r of [x ? q - 1 : -1, x < W - 1 ? q + 1 : -1, q - W, q + W]) if (r >= 0 && r < N && !on[r]) slot[Math.max(s, slope[r])].push(on[q] * N + r)
      }
    }
  // 씨앗이 섞여 들어간 떨어진 조각은 머리가 아니다. 가장 큰 덩어리만 남긴다
  const out = new Uint8Array(N),
    seen = new Uint8Array(N)
  let best = []
  for (let q = 0; q < N; q++) {
    if (on[q] !== 1 || seen[q]) continue
    const list = [q]
    seen[q] = 1
    for (let i = 0; i < list.length; i++) {
      const x = list[i] % W
      for (const r of [x ? list[i] - 1 : -1, x < W - 1 ? list[i] + 1 : -1, list[i] - W, list[i] + W])
        if (r >= 0 && r < N && on[r] === 1 && !seen[r]) {
          seen[r] = 1
          list.push(r)
        }
    }
    if (list.length > best.length) best = list
  }
  for (const q of best) out[q] = 1
  // 머리와 몸이 맞닿은 금에서 색이 뚜렷이 바뀌지 않으면 믿지 않는다
  const jump = []
  for (let y = 4; y < W - 4; y++)
    for (let x = 4; x < W - 4; x++) {
      const q = y * W + x
      if (!out[q] || C[q + 3 * W] < 0) continue
      if (!out[q + W]) jump.push(step(q - 2 * W, q + 3 * W))
    }
  jump.sort((a, b) => a - b)
  return jump.length < 20 || jump[jump.length >> 1] < 40 ? null : out
}
