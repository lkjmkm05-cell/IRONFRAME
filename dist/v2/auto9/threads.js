// CPU로 AI를 돌릴 때 쓸 코어 수. 여러 코어는 사이트가 교차 출처 격리 헤더를 보낼 때만 쓸 수 있다(vercel.json).
// 워커 안에서 워커를 열지 못하는 브라우저에서는 실행 파일이 끝없이 기다리므로 먼저 하나를 열어 본다.
// 휴대폰은 첫 워커를 여는 데도 몇 초가 걸릴 수 있다. 너무 일찍 포기하면 코어 하나로 돌아 네 배 가까이 느려진다.
// 네 개를 넘으면 휴대폰의 느린 코어까지 섞여 이득이 작다.
export async function threads({isolated=globalThis.crossOriginIsolated,cores=navigator.hardwareConcurrency,open=probe,limit=10000}={}){
  const count=Math.min(4,(cores||2)-1)
  if(!isolated||count<2)return 1
  let timer
  const late=new Promise(done=>{timer=setTimeout(done,limit,false)})
  const ready=await Promise.race([open().catch(()=>false),late])
  clearTimeout(timer)
  return ready?count:1
}

// 실행 파일과 같은 방식인 모듈 파일로 연다. blob 주소만 허용하는 브라우저가 있어 blob으로는 확인할 수 없다.
function probe(){
  return new Promise(done=>{
    const worker=new Worker(new URL('./ping.js?v=2',import.meta.url),{type:'module'})
    const end=ok=>{worker.terminate();done(ok)}
    worker.onmessage=()=>end(true)
    worker.onerror=()=>end(false)
  })
}
