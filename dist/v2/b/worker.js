import { cleanMat } from './cleanup.js'
import { inspect } from './inspect.js'
import { diagnose } from './mask.js'
import { cut, align } from './session.js'
import { comparison } from './compare.js'

const studio=comparison()
self.onmessage=async ({data})=>{
  try {
    const {op,index,photo,photos}=data
    let result, transfer=[]
    switch(op) {
      case 'load':
        result=await inspect(data.file,index)
        transfer=[result.rgba.buffer,result.mask.buffer,result.check.highlights.buffer]
        break
      case 'mask': {
        const mask=data.camera ? cleanMat(photo,data.camera) :
          data.threshold==null ? photo.mask : cut(photo,data.threshold)
        result={mask,check:diagnose({...photo,mask})}
        transfer=[mask.buffer,result.check.highlights.buffer]
        break
      }
      case 'align': result=align(photos,photos.length); break
      case 'build':
        result=studio.build(photos,(n,t)=>postMessage({progress:n+'장 복원 중 · '+Math.round(t*100)+'%'}))
        break
      case 'compare':
        result=studio.compare(index)
        transfer=result.flatMap(p=>[p.close.rgba.buffer,p.battle.rgba.buffer])
        break
      case 'clear': studio.clear(); return
      default: throw new Error('지원하지 않는 작업입니다.')
    }
    postMessage({result},transfer)
  } catch(e) {
    postMessage({error:e.message || '사진 처리에 실패했습니다.',index:e.index})
  }
}
