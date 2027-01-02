// 화면에서 뒷머리 계산을 시작한다. 계산을 나눠 맡을 워커도 여기서 함께 열고 닫는다.
// 휴대폰은 메모리가 적으므로 워커를 적게 열고, 메모리를 가장 많이 쓰는 깊이 재기는 한 번에 하나만 한다.
export function room({cores = navigator.hardwareConcurrency || 4, small = matchMedia('(pointer:coarse)').matches} = {}) {
  return small ? {size: Math.max(1, Math.min(4, cores - 2)), most: 1} : {size: Math.max(1, Math.min(8, cores - 1)), most: cores > 5 ? 3 : 1}
}
// input은 worker.js가 받는 자료다. 새 머리(made)나, 몸에 색을 입힐 사진의 자리(shots)를 돌려준다. 돌려주는 stop()을 부르면 계산을 버린다.
export function rebuildHead(input, progress, {size, most} = room()) {
  const open = name => new Worker(new URL(name, import.meta.url), {type: 'module'}),
    workers = []
  const stop = () => {
    for (const w of workers) w.terminate()
    workers.length = 0
  }
  const done = new Promise((ok, no) => {
    const broken = () => no(Error('계산이 중단되었습니다.'))
    const add = name => {
      const w = open(name)
      w.onerror = w.onmessageerror = broken
      workers.push(w)
      return w
    }
    const ports = Array.from({length: size}, () => {
      const {port1, port2} = new MessageChannel()
      add('./task.js?v=2').postMessage(port1, [port1])
      return port2
    })
    const lead = add('./worker.js?v=2')
    lead.onmessage = ({data}) => {
      if (data.stage) return progress?.(data.stage, data.fraction)
      if (data.made || data.shots) ok(data)
      else no(Object.assign(Error(data.error), data))
    }
    lead.postMessage({...input, most, ports}, ports)
  }).finally(stop)
  return {done, stop}
}
