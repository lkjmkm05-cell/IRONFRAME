// 뒤쪽 사진으로 만든 머리를 로봇에 붙인다. 앞에서는 몸 사진의 면만 보이고, 로봇이 돌아서면
// 먼저 새 머리가 옛 면 위로 나타난 뒤 옛 면이 사라진다.
import * as T from '../../t.js'
import {jointMeshes} from '../artic/pieces.js'
import {split, sixteen} from './split.js'

const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
// 보는 방향(정면에서 벗어난 각도와 내려다보는 각도)에 따른 [옛 면, 새 면]의 진하기.
// 머리는 위에서 볼수록 일찍, 날개와 어깨는 늦게 바뀐다.
const width = 30
export function fade(turn, above) {
  const at = m => {
    const v = smooth(m - width / 2, m + width / 2, turn)
    return [Math.min(1, 2 - 2 * v), Math.min(1, 2 * v)]
  }
  return {head: at(103 - 36 * smooth(10, 43, above)), body: at(113)}
}

// 저장한 로봇에는 어느 면을 감출지만 적혀 있으므로, 머리 둘레의 면을 같은 방법으로 다시 나눈다.
// 열여섯 조각의 처지가 모두 같으면 원래 한 면으로 둔다.
export function sort({packed, labels, sight}, {hide, at, r}) {
  const n = labels.length,
    near = split(packed.subarray(0, 9 * n), {at, r}),
    lists = [[], [], []]
  let g = 0
  for (let f = 0; f < n; f++) {
    if (!near[f]) {
      lists[hide[g++]].push([f, null])
      continue
    }
    const own = hide.subarray(g, g + 16)
    g += 16
    if (own.every(v => v === own[0])) lists[own[0]].push([f, null])
    else own.forEach((v, i) => lists[v].push([f, sixteen[i]]))
  }
  if (g !== hide.length) throw Error('뒷머리와 몸의 면이 맞지 않습니다.')
  return lists.map(list => {
    const m = list.length,
      out = new Float32Array(24 * m),
      tags = new Uint8Array(m),
      seen = sight && new sight.constructor(m)
    list.forEach(([f, b], i) => {
      tags[i] = labels[f]
      if (seen) seen[i] = sight[f]
      for (const [from, to, w] of [
        [0, 0, 3],
        [9 * n, 9 * m, 3],
        [18 * n, 18 * m, 2]
      ])
        for (let c = 0; c < 3; c++)
          for (let k = 0; k < w; k++) {
            const s = from + 3 * w * f + k
            out[to + 3 * w * i + c * w + k] = b ? b[c][0] * packed[s] + b[c][1] * packed[s + w] + b[c][2] * packed[s + 2 * w] : packed[s + c * w]
          }
    })
    return {packed: out, labels: tags, sight: seen}
  })
}

const copy = (m, extra) => {
  const c = m.clone()
  c.onBeforeCompile = m.onBeforeCompile
  c.customProgramCacheKey = m.customProgramCacheKey
  return Object.assign(c, extra)
}
const depth = side => new T.MeshBasicMaterial({colorWrite: false, side, transparent: true})
// 날개와 어깨는 안쪽에서도 제 사진 색을 조금 어둡게 보인다.
function lined(m) {
  const c = m.clone()
  c.onBeforeCompile = (s, r) => {
    m.onBeforeCompile(s, r)
    s.fragmentShader = s.fragmentShader.replace('if(!gl_FrontFacing) outgoingLight=vec3(.037,.046,.054);', 'if(!gl_FrontFacing) outgoingLight*=.72;')
  }
  c.customProgramCacheKey = () => m.customProgramCacheKey() + 'lined'
  return c
}
function skin() {
  const m = new T.MeshBasicMaterial({vertexColors: true, side: T.DoubleSide, transparent: true})
  // 작은 면의 가장자리에서 점 색이 튀지 않게 면 안쪽에서 잰다.
  const inside = k => T.ShaderChunk[k].replace(/varying vec(\d) vColor/g, 'centroid varying vec$1 vColor')
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <color_pars_vertex>', inside('color_pars_vertex'))
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_pars_fragment>', inside('color_pars_fragment'))
      .replace('#include <opaque_fragment>', 'if(!gl_FrontFacing) outgoingLight=vec3(.037,.046,.054);\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'back-head'
  return m
}
const plain = /^(wing|guard|arm)[RL]$|^pack$/

// make는 조각을 몸에 붙여 움직이는 로봇으로 만드는 unit.js의 함수다.
export function withBack({packed, labels, rig, manual, rear: back}, image, paint, sight, make) {
  const [body, veil, cloak] = sort({packed, labels, sight}, back)
  const {pieces, extras} = jointMeshes(body.packed, body.labels, rig, image, paint, manual, body.sight)
  const inner = lined(paint),
    outer = copy(paint, {side: T.FrontSide})
  for (const {id, mesh} of pieces)
    if (plain.test(id)) mesh.material = inner
    else if (id === 'head' || id === 'chest') mesh.material = outer
  const actor = make(pieces.concat(extras)),
    {mounts} = actor
  const veils = [veil, cloak].map((part, group) => {
    const list = [],
      shown = copy(paint, {side: T.DoubleSide, transparent: true}),
      first = depth(T.DoubleSide)
    if (part.labels.length)
      for (const {id, mesh} of jointMeshes(part.packed, part.labels, rig, image, paint, manual, part.sight).pieces) {
        const host = mounts.get(id)
        if (!host) continue
        // 깊이를 먼저 그려 겹친 면이 비치지 않게 한다.
        const under = new T.Mesh(mesh.geometry, first),
          over = new T.Mesh(mesh.geometry, shown)
        under.renderOrder = -9
        over.renderOrder = -8
        host.add(under, over)
        list.push(under, over)
      }
    return {list, shown, group}
  })
  const geometry = new T.BufferGeometry(),
    colour = new Float32Array(back.points.length),
    tone = new T.Color()
  for (let i = 0; i < colour.length; i += 3)
    tone.setRGB(back.colour[i] / 255, back.colour[i + 1] / 255, back.colour[i + 2] / 255, T.SRGBColorSpace).toArray(colour, i)
  geometry.setAttribute('position', new T.BufferAttribute(back.points, 3))
  geometry.setAttribute('color', new T.BufferAttribute(colour, 3))
  const fresh = ['head', 'chest'].map((id, i) => {
    const g = i ? new T.BufferGeometry() : geometry,
      m = skin()
    if (i) for (const k of ['position', 'color']) g.setAttribute(k, geometry.attributes[k])
    g.setIndex(new T.BufferAttribute(back[id], 1))
    const under = new T.Mesh(g, depth(T.DoubleSide)),
      over = new T.Mesh(g, m)
    mounts.get(id).add(under, over)
    return {under, over, m}
  })
  const eye = new T.Vector3(),
    neck = new T.Vector3(...rig.pins.head),
    host = mounts.get('head')
  // 반투명한 면은 번호 순서로 그려진다. 그림자와 베기 효과(0)보다는 모두 먼저 그린다.
  // 그리기 바로 전에 카메라 쪽을 보고 진하기를 정한다.
  actor.look = camera => {
    host.updateWorldMatrix(true, false)
    camera.getWorldPosition(eye)
    host.worldToLocal(eye).sub(neck)
    const turn = (Math.abs(Math.atan2(eye.x, eye.z)) * 180) / Math.PI,
      above = (Math.atan2(eye.y, Math.hypot(eye.x, eye.z)) * 180) / Math.PI,
      now = fade(turn, above),
      step = [now.head, now.body]
    veils.forEach(({list, shown}, i) => {
      shown.opacity = step[i][0]
      for (const m of list) m.visible = step[i][0] > 0
    })
    fresh.forEach(({under, over, m}, i) => {
      const v = step[i][1]
      m.opacity = v
      under.visible = over.visible = v > 0
      under.renderOrder = v < 1 ? -7 : -12
      over.renderOrder = v < 1 ? -6 : -11
    })
    return now
  }
  actor.triangles += (back.head.length + back.chest.length) / 3
  return actor
}
