import {prepareNine} from '../auto9/recover.js'
import {orbit} from '../auto9/orbit.js'
import {guard} from '../auto9/guard.js'
import {fitRatios} from './fit.js'
import {keys} from './shape.js'
import {fallback} from './result.js'

export function fitViews(views,progress){
  try{
    const solved=orbit(views,{progress:x=>progress?.('카메라 정렬',x)})
    const {carving,alignment}=guard(views,solved,.68,x=>progress?.('카메라 재정렬',x))
    const result=fitRatios(carving,x=>progress?.('비율 맞춤',x))
    if(alignment.excluded)result.cause=alignment.excluded+'번 사진을 제외했습니다. 촬영 각도와 배경을 확인하세요.'
    else if(Object.keys(result.reasons).length===keys.length)
      result.cause='윤곽을 구분하기 어렵거나 기본 비율과 차이가 작습니다.'
    return result
  }catch(e){
    return fallback(e.message)
  }
}

export async function fitPhotos(files,progress){
  try{
    const ort=await import('../auto9/vendor/ort.wasm.min.mjs')
    ort.env.wasm.numThreads=1
    ort.env.wasm.wasmPaths=new URL('../auto9/vendor/',import.meta.url).href
    const res=await fetch(new URL('../auto9/vendor/u2netp.onnx',import.meta.url))
    if(!res.ok)throw Error()
    const weights=new Uint8Array(await res.arrayBuffer())
    const result=await prepareNine(files,{ort,weights,progress})
    if(result.fallback)return fallback('AI 배경 분리를 실행할 수 없습니다.')
    return fitViews(result.views,progress)
  }catch(e){
    if(/^\d+번/.test(e.message))return fallback(e.message)
    return fallback('사진을 읽거나 AI 배경 분리를 실행할 수 없습니다. 파일 형식과 사진 크기를 확인하세요.')
  }
}
