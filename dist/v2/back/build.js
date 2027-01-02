// 머리 뒤쪽 사진 네 장으로 뒷머리를 만들어 이미 만든 로봇에 얹는다.
// 사진의 자리 찾기 → 깊이 재기 → 머리 하나로 합치기 → 몸에 맞추기 → 다듬기 순서다. 어느 단계든 맞지 않으면 이유를 던진다.
import {look, F0, mul, tr, exp, app, lens, fund, samp} from './math.js'

import {scope, crop, cut, neighbours, agree, mid} from './depth.js'
import {put, visible, far} from './place.js'
import {sculpt, inHead} from './shape.js'
import {split, sixteen} from './split.js'
import {gaze, upper, grow, surface, cameras} from './align.js'

const unfit = (why, code) => Object.assign(Error(why), {unfit: true, code})
const grey = ({rgb, width: w, height: h}) => {
  const g = new Float32Array(w * h)
  for (let k = 0; k < w * h; k++) g[k] = 0.3 * rgb[3 * k] + 0.59 * rgb[3 * k + 1] + 0.11 * rgb[3 * k + 2]
  return {g, w, h}
}

// 짝지은 점이 서로의 사진에서 놓여야 할 선에서 벗어난 정도. 잘못 짝지은 점은 1로만 센다.
function off(links, C) {
  let s = 0,
    n = 0
  for (const {a, b, m} of links) {
    const E = fund(C[a], C[b])
    for (const x of m) {
      const d = samp(E, [x[0], x[1]], [x[2], x[3]]),
        e = d * d
      s += e / (e + 4)
      n++
    }
  }
  return s / n
}
// 첫 사진을 안내한 방향에서 찍은 것으로 보고 전체를 바로 세운다.
function upright(C) {
  const Q = mul(tr(look(0).R), C[0].R)
  return C.map(c => ({...c, R: mul(c.R, tr(Q)), c: app(Q, c.c)}))
}

// 네 사진이 찍힌 자리를 찾는다.
export async function locate(crew, grays, masks, say, {least, more = true, lone = 0} = {}) {
  const jobs = []
  for (let i = 0; i < 4; i++) for (let n = 0; n < 4; n++) jobs.push({gray: grays[i], i, n, least})
  const found = await crew.run('features', jobs, {each: f => say(0.3 * f)})
  // 카메라 대신 로봇을 돌려 찍으면 배경은 제자리에 남는다. 기체 위의 점만 쓴다.
  found.forEach((l, i) => {
    const {g, w, h} = grays[jobs[i].i],
      m = masks[jobs[i].i]
    if (g) found[i] = l.filter(p => m[Math.min((h >> 1) - 1, p.y >> 1) * (w >> 1) + Math.min((w >> 1) - 1, p.x >> 1)])
  })
  const pairs = []
  for (let a = 0; a < 4; a++)
    for (let b = a + 1; b < 4; b++) {
      const A = look(a).c,
        B = look(b).c,
        c = (A[0] * B[0] + A[1] * B[1] + A[2] * B[2]) / Math.hypot(...A) / Math.hypot(...B)
      if (c > 0.6) for (let n = 0; n < 4; n++) if (found[4 * a + n].length && found[4 * b + n].length) pairs.push([a, b, n])
    }
  const same = await crew.run(
      'match',
      pairs.map(([a, b, n]) => ({a: found[4 * a + n], b: found[4 * b + n]})),
      {each: f => say(0.3 + 0.1 * f)}
    ),
    by = {}
  pairs.forEach(([a, b, n], i) => (by[a + ',' + b] ??= []).push(...same[i].map(m => [...m, n])))
  const links = Object.entries(by)
    .map(([k, m]) => ({a: +k[0], b: +k[2], m}))
    .filter(e => e.m.length >= 20)
  const poses = await crew.run(
    'meet',
    links.map(({a, b, m}, i) => ({
      A: {...look(a), f: F0},
      B: {...look(b), f: F0},
      m: m.filter(x => x[4] < 0.88).map(x => [...x.slice(0, 7), Math.min(1, (0.95 - x[4]) / 0.25)]),
      seed: 1000 + i
    })),
    {each: f => say(0.4 + 0.15 * f)}
  )
  const extra = more ? grays.map((_, i) => found.filter((_, k) => jobs[k].i === i).flatMap(l => l.map(({x, y, s}) => ({x, y, s})))) : []
  await crew.share('cameras', {pairs: links, poses, grays, extra, lone})
  const starts = links.filter(e => Math.abs(e.a - e.b) === 1).length
  const tries = (
    await crew.run(
      'cameras',
      Array.from({length: starts}, (_, start) => ({start})),
      {most: Math.min(4, crew.size), each: f => say(0.55 + 0.45 * f)}
    )
  ).filter(t => t?.use.every(Boolean))
  await crew.share('cameras', null)
  // 점 수는 출발점이 달라도 비슷하다. 처음에 짝지은 모든 점에서 덜 어긋나는 자리를 고른다.
  for (const t of tries) t.off = off(links, t.C)
  tries.sort((a, b) => a.off - b.off)
  if (tries[0]) tries[0].C = upright(tries[0].C)
  return {
    best: tries[0],
    found,
    matches: links,
    links: links.map((e, i) => [e.a + 1, e.b + 1, e.m.length, Math.round(poses[i].s), Math.round(poses[i].z)]),
    tries: tries.map(t => [t.n3, +t.off.toFixed(4)])
  }
}
// 사진 네 장의 한가운데를 지나는 선이 모이는 곳이 머리다. 크기는 찍은 거리로 어림한다.
export function settle({C}) {
  const A = new Array(9).fill(0),
    b = [0, 0, 0]
  for (const c of C) {
    const z = c.R.slice(6)
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const p = +(i === j) - z[i] * z[j]
        A[3 * i + j] += p
        b[i] += p * c.c[j]
      }
  }
  const [a, d, e, f, g, h, k, l, m] = A,
    D = a * (g * m - h * l) - d * (f * m - h * k) + e * (f * l - g * k)
  const at = [
    ((g * m - h * l) * b[0] + (e * l - d * m) * b[1] + (d * h - e * g) * b[2]) / D,
    ((h * k - f * m) * b[0] + (a * m - e * k) * b[1] + (e * f - a * h) * b[2]) / D,
    ((f * l - g * k) * b[0] + (d * k - a * l) * b[1] + (a * g - d * f) * b[2]) / D
  ]
  const size = (1.3222 * C.length) / C.reduce((s, c) => s + Math.hypot(...c.c.map((v, i) => v - at[i])), 0)
  return {scale: size, from: [at[0] - 0.009, at[1] + 0.065, at[2] + 0.021], to: [0.023, -0.045, -0.13]}
}
const moved = ({scale, from, to}, X) => X.map((v, i) => (v - from[i]) * scale + to[i])

// 사진마다 깊이를 재어 머리 하나로 합친다.
async function measure(crew, frame, C, back, grays, most, say) {
  scope(frame)
  const {width: w, height: h} = back,
    cams = C.map(crop),
    near = neighbours(C),
    I = cams.map((c, i) => cut(grays[i].g, w, h, c)),
    pictures = cams.map((c, i) => cut(back.photos[i], w, h, c, 3))
  if (near.some(n => !n.length)) throw unfit('네 사진의 각도가 서로 너무 다르거나 같습니다.', 'angles')
  const raw = await crew.run(
    'depth',
    cams.map((v, i) => ({frame, v, I: I[i], near: near[i].map(k => ({c: cams[k], g: I[k]}))})),
    {most, each: f => say(0.6 * f)}
  )
  scope(frame)
  const oks = agree(cams, near, raw),
    deps = raw.map(r => r.dep),
    sure = oks.map(o => {
      let n = 0
      for (const v of o) if (v >= 2) n++
      return n / o.length
    })
  const fills = await crew.run(
    'complete',
    cams.map((_, ref) => ({frame, cams, deps, oks, ref, picture: pictures[ref]})),
    {each: f => say(0.6 + 0.25 * f)}
  )
  const [mesh] = await crew.run('merge', [{frame, cams, fills, pictures, masks: back.masks, width: w >> 1, height: h >> 1}])
  say(1)
  return {cams, fills, mesh, sure}
}

// 몸 모형과 카메라를 키 .875, 목의 자리를 맞춘 좌표로 옮긴다. 다듬는 단계의 길이는 모두 이 좌표에서 정했다.
const tall = 0.875,
  neck = [-0.0056341, 0.2385477, 0.0032698]
export function canon(packed, count, rig) {
  const s = tall / rig.height,
    t = neck.map((v, k) => v - s * rig.pins.head[k])
  return frameOf(packed, count, s, t)
}
function frameOf(packed, count, s, t) {
  const pos = new Float32Array(9 * count)
  for (let i = 0; i < pos.length; i++) pos[i] = s * packed[i] + t[i % 3]
  return {
    pos,
    s,
    t,
    matrix: m => m.map((v, i) => (i < 12 ? v : s * v - t[0] * m[i - 12] - t[1] * m[i - 8] - t[2] * m[i - 4])),
    point: p => p.map((v, k) => s * v + t[k]),
    undo: X => {
      const o = new Float32Array(X.length)
      for (let i = 0; i < o.length; i++) o[i] = (X[i] - t[i % 3]) / s
      return o
    }
  }
}
// 머리 모양이 몸 사진과 이어지지 않을 때, 등과 어깨의 무늬로 네 사진의 자리를 찾는다.
// 몸 모형은 이미 길게 내려온 머리까지 갖고 있으므로 새로 만들지 않고 이 사진들의 색을 입힌다.
export async function pattern(crew, {C, found, matches}, body, pos, say = () => {}) {
  const {width, height} = body,
    views = body.views.filter(v => v.slot >= 4 && v.slot <= 6),
    jobs = []
  for (const v of views) {
    const gray = upper(v, width, height)
    if (gray) for (let n = 0; n < 4; n++) jobs.push({v, gray, n, least: 0.5, turn: gaze(v.matrix), i: 0})
  }
  const ours = await crew.run(
      'features',
      jobs.map(({v, ...job}) => job),
      {each: f => say(0.4 * f)}
    ),
    both = []
  jobs.forEach(({v, gray, n}, k) => {
    for (let i = 0; i < 4; i++) if (found[4 * i + n].length && ours[k].length) both.push({i, v, gray, a: found[4 * i + n], b: ours[k]})
  })
  const same = await crew.run(
      'match',
      both.map(({a, b}) => ({a, b})),
      {each: f => say(0.4 + 0.4 * f)}
    ),
    pairs = same.flatMap((l, k) => {
      const {i, v, gray} = both[k]
      return l.map(([x, y, u, w, r]) => [i, v.slot, x, y, gray.x0 + u / grow, gray.y0 + w / grow, r])
    }),
    shots = Object.fromEntries(views.map(v => [v.slot, {matrix: v.matrix, at: surface(pos, v.matrix, width, height)}]))
  const [fit] = await crew.run('align', [{C, links: matches, pairs, shots, width, height}])
  say(1)
  return fit
}

// 머리와 몸의 비율, 목의 깊이는 로봇마다 다르다. 다듬는 길이는 머리에 맞춰 정했으므로 찾아낸 머리가 정한 크기와 자리에 오게 좌표를 바꾼다.
export function centre(packed, count, frame, p) {
  const g = goal.scale / Math.exp(p[6]),
    at = put(p, mid),
    c = goal.aim.map((v, k) => v - g * at[k])
  return {
    frame: frameOf(
      packed,
      count,
      g * frame.s,
      frame.t.map((v, k) => g * v + c[k])
    ),
    p: [...p.slice(0, 3), ...c.map((v, k) => g * p[3 + k] + v), Math.log(goal.scale)]
  }
}
const spot = {at: [-0.001, 0.32, 0.03], r: 0.2}
function refine(pos, labels, near) {
  let N = 0
  for (const v of near) N += v ? 16 : 1
  const P = new Float32Array(9 * N),
    L = new Uint8Array(N)
  let i = 0
  near.forEach((v, f) => {
    if (!v) {
      P.set(pos.subarray(9 * f, 9 * f + 9), 9 * i)
      L[i++] = labels[f]
      return
    }
    for (const b of sixteen) {
      for (let c = 0; c < 3; c++)
        for (let k = 0; k < 3; k++) P[9 * i + 3 * c + k] = b[c][0] * pos[9 * f + k] + b[c][1] * pos[9 * f + 3 + k] + b[c][2] * pos[9 * f + 6 + k]
      L[i++] = labels[f]
    }
  })
  return {P, L}
}

// 머리를 몸의 어디에 어떤 크기로 놓을지 찾는다.
async function place(crew, mesh, body, pos, labels, keys, pin, say) {
  const H = keys.indexOf('head'),
    picked = []
  labels.forEach((l, f) => {
    if (l === H) picked.push(f)
  })
  const head = new Float32Array(9 * picked.length)
  picked.forEach((f, i) => head.set(pos.subarray(9 * f, 9 * f + 9), 9 * i))
  let lo = Infinity,
    hi = -Infinity
  for (let i = 1; i < pos.length; i += 27) {
    lo = Math.min(lo, pos[i])
    hi = Math.max(hi, pos[i])
  }
  const views = body.views
    .filter(v => v.slot >= 3 && v.slot <= 7)
    .map(({slot, matrix, eye, rgb, mask}) => ({
      slot,
      matrix,
      eye,
      rgb,
      mask,
      width: 2 * body.width,
      height: 2 * body.height,
      ...visible(pos, labels, keys, matrix, body.width, body.height)
    }))
  await crew.share('seat', {mesh, views, head, pin, lo, hi})
  const team = 8,
    tries = 2200,
    all = (kind, make, from, to) =>
      crew
        .run(
          kind,
          Array.from({length: team}, (_, i) => make(i)),
          {each: f => say(from + (to - from) * f)}
        )
        .then(r => r.flat()),
    sort = l => l.sort((a, b) => b[0] - a[0])
  const apart = (l, g, n) => {
    const o = []
    for (const v of l) if (v[0] > 0 && o.length < n && o.every(u => far(mesh.P, u[1], v[1], hi - lo) > g)) o.push(v)
    return o
  }
  let pool = sort(await all('begin', i => ({seed: 100 + i, tries, part: i, parts: team}), 0, 0.55)),
    step = 0
  // 처음 두 번은 서로 떨어진 후보의 둘레를, 마지막에는 가장 좋은 셋의 둘레를 다시 푼다.
  for (const [n, g, weight] of [
    [8, 0.5, 1],
    [4, 0.4, 1],
    [3, 0.25, 0.15]
  ]) {
    const from = apart(pool, g, n).map(v => v[1])
    if (!from.length) throw unfit('몸 사진에서 이 머리를 찾지 못했습니다.', 'place')
    step++
    pool = sort(
      (weight === 1 ? pool : []).concat(
        await all('again', turn => ({seed: 1000 * step + turn, turn, from, weight}), 0.4 + 0.15 * step, 0.55 + 0.15 * step)
      )
    ).slice(0, 32)
  }
  await crew.share('seat', null)
  // 가장 좋은 몇 개 가운데 나머지와 가장 가까운 것을 고른다.
  const top = pool.slice(0, 6),
    gap = top.map(a => top.map(b => far(mesh.P, a[1], b[1], hi - lo)).sort((x, y) => x - y)[Math.min(3, top.length - 1)]),
    i = gap.indexOf(Math.min(...gap))
  return {p: top[i][1], points: top[i][0], spread: gap[i], ...top[i][2]}
}

// 몸에 견준 머리의 크기가 예상과 많이 다르면 사진을 아주 멀리서나 가까이서 찍은 것이다. 크기를 고쳐 다시 잰다.
const goal = {scale: 0.3515}
function drift({p}) {
  const s = Math.exp(p[6]) / goal.scale,
    c = put(p, mid),
    off = Math.hypot(...c.map((v, k) => v - goal.aim[k]))
  return {s, off}
}
goal.aim = put([0.0898, 2.9955, -0.1767, 0.00971, 0.33185, 0.01995, -1.04545], [0.023, -0.045, -0.13])

// 다른 로봇의 머리를 얹지 않게 막는 기준. 같은 로봇은 점수 180 이상, 짝지은 점 84개 이상, 겹침 0.45 이상이었고
// 다른 로봇 세 대는 점수 118 이하, 점 30개 이하였다. stray와 hole은 만든 머리를 네 사진에 대 본 오차(%)다.
export const limits = {points: 150, good: 55, cover: 0.3, spread: 0.6, stray: 5, hole: 14, front: 20}
export const fits = ({points, good, cover, spread}) =>
  points >= limits.points && good >= limits.good && cover >= limits.cover && spread <= limits.spread

// 무늬로 찾은 자리를 믿을 기준. 같은 로봇은 맞는 점이 41개, 칸 순서가 틀리면 21개였고 다른 로봇과 짝지은 여섯 번은 모두 6개 이하였다.
export const same = ({good, photos}) => good >= 16 && photos === 4
// 뒤쪽 사진은 로봇의 뒤, 목보다 높은 곳에서 찍힌다.
const behind = (eye, {pins: {head}}) => eye[2] < head[2] && eye[1] > head[1]

export async function rebuild({packed, labels, rig, body, back}, crew, {say = () => {}, log = () => {}, most = 3} = {}) {
  const order = [0, 1, 2, 3]
  if (back.photos.length !== 4) throw unfit('뒤쪽 사진 네 장이 필요합니다.', 'count')
  const slots = new Set(body.views.map(v => v.slot))
  if (![4, 5, 6].every(s => slots.has(s))) throw unfit('몸의 뒤쪽 사진이 모자랍니다.', 'body')
  const clock = () => Math.round(performance.now() - t0),
    t0 = performance.now()
  lens(back)
  await crew.share('lens', {width: back.width, height: back.height, focal: back.focal})
  const grays = back.photos.map(rgb => grey({rgb, width: back.width, height: back.height}))
  const note = ({found, matches, ...rest}) => ({...rest, ms: clock()})
  let {best, ...facts} = await locate(crew, grays, back.masks, f => say('자리', f))
  log('자리', note(facts))
  const poor = () => !best || best.n3 < 30
  if (poor()) {
    // 오른쪽 뒤와 왼쪽 뒤를 바꿔 넣는 일이 가장 흔하다.
    for (const list of [back.photos, back.masks, grays, order]) [list[1], list[2]] = [list[2], list[1]]
    ;({best, ...facts} = await locate(crew, grays, back.masks, f => say('자리', f)))
    log('바꾼 자리', note(facts))
  }
  if (poor()) throw unfit('네 사진이 서로 이어지지 않습니다.', 'link')
  // 머리를 새로 만들어 얹지 못하면 몸의 머리를 그대로 두고 사진의 색만 입힌다.
  const colour = async error => {
    const found = await pattern(crew, {...facts, C: best.C}, body, packed.subarray(0, 9 * labels.length), f => say('무늬', f)),
      shots = found.p && cameras(best.C, found.p)
    log('무늬', {...found, ms: clock()})
    if (!same(found) || !shots.every(({eye}) => behind(eye, rig))) throw error
    return {shots: shots.map((v, i) => ({...v, photo: order[i], mask: back.masks[i], width: back.width >> 1, height: back.height >> 1}))}
  }
  const {keys} = rig,
    over = frame => ({...body, views: body.views.map(v => ({...v, matrix: frame.matrix(v.matrix), eye: frame.point(v.eye)}))})
  let frame = canon(packed, labels.length, rig),
    shown = over(frame)
  let fit = settle(best),
    head,
    C,
    seat
  for (let round = 0; ; round++) {
    C = best.C.map(c => ({R: c.R, f: c.f, c: moved(fit, c.c)}))
    head = await measure(crew, 'head', C, back, grays, most, f => say('깊이', (round + 0.9 * f) / 2))
    log('깊이', {sure: head.sure, faces: head.mesh.I.length / 3, ms: clock()})
    try {
      seat = await place(crew, head.mesh, shown, frame.pos, labels, keys, frame.point(rig.pins.head), f => say('맞춤', (round + f) / 2))
    } catch (error) {
      if (error.code !== 'place') throw error
      return colour(error)
    }
    log('맞춤', {...seat, ms: clock()})
    scope('head')
    const d = drift(seat)
    log('어긋남', d)
    // 몸과 거의 이어지지 않으면 다른 로봇이다. 다시 재지 않는다.
    if (seat.points < 100 || seat.good < 40) break
    if (round || Math.abs(Math.log(d.s)) < 0.45) break
    fit = {...fit, scale: fit.scale * d.s}
  }
  if (!fits(seat)) return colour(unfit('머리가 몸 사진의 머리와 맞지 않습니다.', 'place'))
  const own = centre(packed, labels.length, frame, seat.p)
  frame = own.frame
  shown = over(frame)
  const around = {at: spot.at.map((v, k) => (v - frame.t[k]) / frame.s), r: spot.r / frame.s},
    near = split(packed.subarray(0, 9 * labels.length), around)
  const wide = await measure(crew, 'wide', C, back, grays, most, f => say('목 둘레', f))
  log('목 둘레', {sure: wide.sure, faces: wide.mesh.I.length / 3, ms: clock()})
  say('다듬기', 0)
  const {P, L} = refine(frame.pos, labels, near),
    done = sculpt({pb: own.p, head, wide, back, body: shown, pos: P, lab: L, keys})
  say('다듬기', 1)
  log('다듬기', {score: done.score, before: done.before, back: done.back, plane: done.plane, faces: done.J.length / 3, ms: clock()})
  const {score} = done
  if (score.stray > limits.stray || score.hole > limits.hole || score.front > limits.front)
    return colour(unfit('만든 뒷머리가 사진과 많이 다릅니다.', 'score'))
  return {...pack(done, P, frame), ...around}
}
// 앞에서만 보일 옛 면을 머리(1)와 날개·어깨(2)로, 새 면을 머리와 가슴으로 나눈다. 좌표는 몸의 것으로 되돌린다.
export function pack({X, J, C, gone, low: neck = 0.258}, P, frame) {
  const hide = new Uint8Array(gone.length),
    head = [],
    chest = []
  gone.forEach((g, f) => {
    if (!g) return
    const c = [0, 1, 2].map(k => (P[9 * f + k] + P[9 * f + 3 + k] + P[9 * f + 6 + k]) / 3)
    hide[f] = inHead(c, neck) ? 1 : 2
  })
  for (let t = 0; t < J.length; t += 3) {
    const c = [0, 1].map(k => (X[3 * J[t] + k] + X[3 * J[t + 1] + k] + X[3 * J[t + 2] + k]) / 3),
      low = Math.abs(c[0] + 0.001) > 0.058 ? 0.315 : neck,
      v = [J[t], J[t + 1], J[t + 2]]
    if (c[1] > low - 0.006) head.push(...v)
    if (c[1] < low + 0.006) chest.push(...v)
  }
  const colour = new Uint8Array(X.length)
  for (let i = 0; i < X.length / 3; i++) for (let k = 0; k < 3; k++) colour[3 * i + k] = C[4 * i + k]
  return {points: frame.undo(X), colour, head: Uint32Array.from(head), chest: Uint32Array.from(chest), hide}
}
