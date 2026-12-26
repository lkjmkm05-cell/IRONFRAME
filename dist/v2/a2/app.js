import {viewer} from './viewer.js'
import {holdouts} from './protocol.js'

const receive=viewer(holdouts)
try {
  const worker=new Worker(new URL('./build.worker.js',import.meta.url),{type:'module'})
  worker.onmessage=({data})=>{
    if (data.stage==='done' || data.stage==='error') worker.terminate()
    receive(data)
  }
  worker.onerror=e=>{
    worker.terminate()
    receive({stage:'error',message:e.message || 'Worker를 시작하지 못했습니다.'})
  }
  worker.postMessage({})
} catch (e) {
  receive({stage:'error',message:e.message})
}
