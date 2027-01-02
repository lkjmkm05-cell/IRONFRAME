// 새 머리에 붙은 가짜 덩어리와, 등판에서 되살린 옛 면의 부스러기를 걷어 낸다.

// 꼭짓점 셋 가운데 둘 이상이 사진의 배경 앞에 놓이는 새 면을 뺀다. 볼과 뿔 옆에 붙은 덩어리가 여기서 빠진다.
export function carve(made, stray) {
  const {X, J} = made,
    out = Uint8Array.from({length: X.length / 3}, (_, i) => (stray([X[3 * i], X[3 * i + 1], X[3 * i + 2]]) ? 1 : 0)),
    kept = []
  for (let t = 0; t < J.length; t += 3) if (out[J[t]] + out[J[t + 1]] + out[J[t + 2]] < 2) kept.push(J[t], J[t + 1], J[t + 2])
  return {...made, J: Uint32Array.from(kept)}
}

// gone은 빼기로 한 몸의 면, still은 그중 되살린 것을 0으로 바꾼 목록이다. still을 고친다.
// 몸의 뒤쪽 사진에 찍힌 자리만 되살린다. 찍히지 않은 면은 짐작으로 이은 것이라 새로 잰 면을 뚫고 나온다.
// 면 하나씩 정하면 가장자리가 뜯기므로 둘레의 면과 함께 정하고, 홀로 떨어진 작은 조각은 되살리지 않는다.
export function rejoin(pos, gone, still, shown, {size = 0.008, least = 0.0025} = {}) {
  const back = []
  for (let f = 0; f < gone.length; f++) if (gone[f] && !still[f]) back.push(f)
  const votes = new Map(),
    cell = f => [0, 1, 2].map(k => Math.floor((pos[9 * f + k] + pos[9 * f + 3 + k] + pos[9 * f + 6 + k]) / 3 / size) + 500),
    key = (x, y, z) => (x * 1e3 + y) * 1e3 + z,
    area = f => {
      const u = [0, 1, 2].map(k => pos[9 * f + 3 + k] - pos[9 * f + k]),
        v = [0, 1, 2].map(k => pos[9 * f + 6 + k] - pos[9 * f + k])
      return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2
    }
  for (const f of back) {
    const k = key(...cell(f)),
      v = votes.get(k) ?? [0, 0],
      a = area(f)
    v[0] += a
    if (shown(f)) v[1] += a
    votes.set(k, v)
  }
  const kept = back.filter(f => {
    const [x, y, z] = cell(f)
    let all = 0,
      seen = 0
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++)
        for (let c = -1; c < 2; c++) {
          const v = votes.get(key(x + a, y + b, z + c))
          if (!v) continue
          all += v[0]
          seen += v[1]
        }
    return seen > 0.5 * all
  })
  const id = new Map(),
    up = [],
    root = x => {
      while (up[x] !== x) x = up[x] = up[up[x]]
      return x
    },
    corner = kept.map(f => {
      const v = [0, 3, 6].map(o => {
        const k = [0, 1, 2].map(e => Math.round(pos[9 * f + o + e] * 2e4)).join()
        if (!id.has(k)) {
          id.set(k, up.length)
          up.push(up.length)
        }
        return id.get(k)
      })
      up[root(v[0])] = root(v[1])
      up[root(v[1])] = root(v[2])
      return v[0]
    }),
    whole = new Map()
  kept.forEach((f, i) => whole.set(root(corner[i]), (whole.get(root(corner[i])) ?? 0) + area(f)))
  for (const f of back) still[f] = 1
  kept.forEach((f, i) => {
    if (whole.get(root(corner[i])) > least) still[f] = 0
  })
}
