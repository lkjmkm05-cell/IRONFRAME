// 머리 둘레의 면을 열여섯으로 나눈다. 빼는 경계가 큰 삼각형 모양으로 뜯기지 않는다.
const quarter = t => {
  const m = (a, b) => a.map((v, k) => (v + b[k]) / 2),
    [a, b, c] = t,
    d = m(a, b),
    e = m(b, c),
    f = m(c, a)
  return [
    [a, d, f],
    [d, b, e],
    [f, e, c],
    [d, e, f]
  ]
}
export const sixteen = quarter([
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1]
]).flatMap(quarter)
// 면의 가운데가 머리 둘레에 드는지. 만들 때와 전투에서 똑같이 나눠야 하므로 몸의 좌표 그대로 잰다.
export function split(pos, {at, r}) {
  const n = pos.length / 9,
    list = new Uint8Array(n)
  for (let f = 0; f < n; f++)
    list[f] = Math.hypot(...at.map((v, k) => (pos[9 * f + k] + pos[9 * f + 3 + k] + pos[9 * f + 6 + k]) / 3 - v)) < r ? 1 : 0
  return list
}
