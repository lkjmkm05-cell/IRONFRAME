// 자리를 찾은 머리 뒤쪽 사진의 색을 몸에 더 입힌다. 모양과 관절은 그대로다.
export function recolour(result,shots){
  const worker=new Worker(new URL('../artic/worker.js?v=2',import.meta.url),{type:'module'})
  const done=new Promise((ok,no)=>{
    worker.onerror=worker.onmessageerror=()=>no(Error('색을 입히다가 멈췄습니다.'))
    worker.onmessage=({data})=>data.error?no(Error(data.error)):ok({packed:data.packed,texture:data.texture,angles:data.angles})
    worker.postMessage({...result,backs:shots})
  }).finally(()=>worker.terminate())
  return {done,stop:()=>worker.terminate()}
}
