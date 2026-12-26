// Pixels come from a single-sample WebGL target with an opaque object and clear background.
export function silhouette(rgba, width, height) {
  if (rgba.length !== 4 * width * height) throw Error('렌더 크기가 맞지 않습니다.')
  const mask = new Uint8Array(width * height)
  let count = 0
  for (let i = 0; i < mask.length; i++) {
    if (!rgba[4 * i + 3]) continue
    if (i < width || i >= mask.length - width || i % width === 0 || i % width === width - 1) {
      throw Error('기체가 화면 경계에 닿았습니다. 카메라 범위를 확인하세요.')
    }
    mask[i] = 1
    count++
  }
  if (!count) throw Error('렌더에 기체가 없습니다.')
  return mask
}

export function compareMasks(reference, actual) {
  if (reference.length !== actual.length) throw Error('서로 다른 크기의 마스크입니다.')
  const diff = new Uint8ClampedArray(reference.length * 4)
  const colors = [[0,0,0,0], [255,125,79,255], [43,224,222,255], [116,137,151,255]]
  let shared = 0, excess = 0, missing = 0
  for (let i = 0; i < reference.length; i++) {
    const key = (reference[i] ? 2 : 0) + (actual[i] ? 1 : 0)
    if (key === 3) shared++
    if (key === 2) missing++
    if (key === 1) excess++
    if (key) diff.set(colors[key], 4 * i)
  }
  if (!shared && (!missing || !excess)) throw Error('빈 마스크는 평가할 수 없습니다.')
  return {diff, shared, excess, missing, iou: shared / (shared + excess + missing)}
}
