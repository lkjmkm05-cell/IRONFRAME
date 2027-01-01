// 오래 걸리는 계산을 여러 워커에 나눠 맡긴다. 워커 안에서 워커를 열지 못하는 브라우저가 있어,
// 워커는 화면(run.js)이 모두 열고 여기서는 이어진 통로로만 주고받는다.
export function crew(ports) {
  const size = ports.length
  const ask = (port, message) =>
    new Promise((ok, no) => {
      port.onmessage = ({data}) => (data.error ? no(Error(data.error)) : ok(data.result))
      port.onmessageerror = () => no(Error('계산 결과를 읽지 못했습니다.'))
      port.postMessage(message)
    })
  return {
    size,
    // 여러 일이 함께 쓰는 자료를 모든 워커에 미리 둔다.
    share: (name, value) => Promise.all(ports.map(p => ask(p, {share: name, value}))),
    // most는 메모리를 많이 쓰는 일을 한꺼번에 몇 개까지 돌릴지다.
    async run(kind, jobs, {most = size, each} = {}) {
      const out = []
      let next = 0,
        done = 0
      await Promise.all(
        ports.slice(0, most).map(async p => {
          while (next < jobs.length) {
            const i = next++
            out[i] = await ask(p, {kind, job: jobs[i]})
            each?.(++done / jobs.length)
          }
        })
      )
      return out
    }
  }
}
