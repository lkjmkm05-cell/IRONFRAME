function point(p) {
  if (!p || p.length !== 3 || !Array.from(p).every(Number.isFinite))
    throw Error('관절 좌표를 확인하세요.')
  return Array.from(p)
}
const same = (a,b) => a.every((x,i) => x === b[i])

// Call move or paint once at pointer-up. Undo records only the affected pin
// or faces, independent of the number of pointer samples in the gesture.
// painted는 저장한 로봇에 이미 칠해 둔 면이다. 모두 되돌려도 남는다.
export function journal(initialPins,painted=[]) {
  const base = Object.fromEntries(Object.entries(initialPins).map(([k,p]) => [k,point(p)]))
  const pins = {}, overrides = new Map(), owners = new Map(), history = []
  function reset() {
    for (const [k,p] of Object.entries(base)) pins[k] = p.slice()
    overrides.clear()
    owners.clear()
    history.length = 0
    for (const [id,label] of painted) { overrides.set(id,label); owners.set(id,painted) }
  }
  reset()

  function move(key,xyz) {
    if (!Object.hasOwn(base,key)) throw Error('알 수 없는 관절입니다.')
    const next = point(xyz), previous = pins[key]
    if (same(previous,next)) return false
    history.push(() => { pins[key] = previous })
    pins[key] = next
    return true
  }

  function setFace(id,label,owner) {
    if (label === undefined) {
      overrides.delete(id)
      owners.delete(id)
    } else {
      overrides.set(id,label)
      owners.set(id,owner)
    }
  }
  function paint(ids,part,auto) {
    if (!Number.isInteger(part) || part < 0 || part > 255) throw Error('파츠 번호를 확인하세요.')
    const changes = []
    for (const id of new Set(ids)) {
      if (!Number.isInteger(id) || id < 0 || id >= auto.length) throw Error('삼각형 번호를 확인하세요.')
      const next = auto[id] === part ? undefined : part
      if (next !== overrides.get(id)) changes.push([id,overrides.get(id),owners.get(id),next])
    }
    if (!changes.length) return false
    const stroke = Symbol()
    for (const [id,,,next] of changes) setFace(id,next,stroke)
    history.push(() => {
      for (const [id,label,owner] of changes) setFace(id,label,owner)
    })
    return true
  }
  function undo() {
    if (!history.length) return false
    history.pop()()
    return true
  }

  // Pin edits can change the automatic segmentation. Compare against the
  // current labels and count each surviving brush gesture only once.
  function counts(auto) {
    const parts = new Set(), strokes = new Set()
    let faces = 0
    for (const [id,part] of overrides) if (part !== auto[id]) {
      parts.add(part)
      strokes.add(owners.get(id))
      faces++
    }
    return {
      pins:Object.keys(base).filter(k => !same(base[k],pins[k])).length,
      parts:parts.size, faces, strokes:strokes.size, canUndo:history.length > 0
    }
  }
  return {pins,overrides,move,paint,undo,reset,counts}
}
