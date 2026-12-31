import {prepareNine} from '../auto9/recover.js'
import {orbit} from '../auto9/orbit.js'
import {inspectAlignment} from '../auto9/guard.js'
import {reverse} from '../auto/session.js'
import {estimateRatios} from './fit.js'
import {completeForeground} from './foreground.js'
import {photoColors} from './color.js'
import {findShapes} from './part-shapes.js'
import {fallback} from './result.js'

function align(views,exclude,progress){
  const solved=orbit(views,{exclude,progress})
  const {projected,suspects}=inspectAlignment(views,solved,.68)
  const images=projected.filter((_,i)=>i!==exclude)
  return {images,suspects}
}

// 반대 방향은 진단에만 사용한다. 같은 사진끼리 치수 채택 전 일치도를 비교한다.
function wrongDirection(views,exclude,estimate,progress){
  if(estimate.iou>=.92)return false
  const slot=exclude>0&&exclude<8?8-exclude:exclude
  const opposite=align(reverse(views),slot,x=>progress?.('촬영 방향 확인',x))
  const other=estimateRatios(opposite.images)
  return other.iou>=.70&&other.iou-estimate.iou>=.08
}

function unusable({mask,width,height,audit}){
  if(audit?.unresolved||!(mask instanceof Uint8Array)||mask.length!==width*height)return true
  let area=0
  for(const bit of mask)area+=bit
  return area<30||area>.92*mask.length
}

// 색은 비율 판정이 끝나고 전체 검사를 통과한 경우에만 추가한다.
export function withColors(result,estimate,progress){
  if(result.cause)return result
  try{
    const projection=estimate.projection(result.values)
    if(!projection.images.every(v=>v.rgba))return result
    const colors=photoColors(projection,progress)
    return {...result,colors}
  }catch{
    return result
  }
}

export function withShapes(result,estimate,progress,recover=findShapes){
  if(result.cause)return result
  try{
    const projection=estimate.projection(result.values)
    if(!projection.images.every(view=>view.rgba))return result
    return {...result,shapes:recover(projection,result.values,progress)}
  }catch{
    return result
  }
}

export function fitViews(input,progress,recoverShapes){
  try{
    if(input.length!==9)return fallback('정면부터 8장과 윗면 1장이 필요합니다.')
    const views=input.map(completeForeground)
    const missing=views.flatMap((v,i)=>unusable(v)?[i]:[])
    const failure=indices=>fallback(indices.map(i=>(i+1)+'번').join(', ')+' 사진의 윤곽과 촬영 각도를 확인하세요.')
    if(missing.length>1)return failure(missing)

    // 의심 사진이 여러 장이어도 한 장의 누락이 다른 카메라까지 흔들었을 수 있다.
    // 정렬에 실패하면 원래 각도 자리를 보존한 채 한 장씩 제외하고 같은 검사를 반복한다.
    const attempts=[missing[0]??-1]
    let problems=missing
    for(const exclude of attempts){
      const stage=exclude<0?'카메라 정렬':(exclude+1)+'번 제외 후 재정렬'
      const {images,suspects}=align(views,exclude,x=>progress?.(stage,x))
      if(exclude>=0&&suspects.length)continue
      const estimate=estimateRatios(images)
      if(wrongDirection(views,exclude,estimate,progress))
        return fallback('사진을 반대 방향으로 돌며 찍은 것 같습니다. 2~8번 순서를 확인하세요.')

      // 다른 사진과의 교차만으로는 전경이 지나치게 넓은 사진을 찾기 어렵다.
      const bad=estimate.perView.flatMap((score,i)=>score<.5?[i]:[])
      if(!suspects.length&&!bad.length){
        const ratios=estimate.finish(x=>progress?.('비율 맞춤',x))
        const result=withShapes(withColors(ratios,estimate,progress),estimate,progress,recoverShapes)
        if(exclude>=0){
          const note=(exclude+1)+'번 사진을 제외했습니다. 촬영 각도와 배경을 확인하세요.'
          result.cause=[note,result.cause].filter(Boolean).join(' ')
        }
        return result
      }
      if(exclude>=0)continue
      problems=[...new Set([...suspects,...bad])]
      const order=views.map((_,i)=>i).sort((a,b)=>estimate.perView[a]-estimate.perView[b])
      attempts.push(...new Set([...bad,...order.filter(i=>suspects.includes(i)),...order]))
    }
    return failure(problems)
  }catch(e){
    return fallback(e.message)
  }
}

export async function fitPhotos(files,progress,recoverShapes){
  try{
    const ort=await import('../auto9/vendor/ort.wasm.min.mjs')
    ort.env.wasm.numThreads=1
    ort.env.wasm.wasmPaths=new URL('../auto9/vendor/',import.meta.url).href
    const res=await fetch(new URL('../auto9/vendor/u2netp.onnx',import.meta.url))
    if(!res.ok)throw Error()
    const weights=new Uint8Array(await res.arrayBuffer())
    const result=await prepareNine(files,{ort,weights,progress})
    if(result.fallback)return fallback('AI 배경 분리를 실행할 수 없습니다.')
    return fitViews(result.views,progress,recoverShapes)
  }catch(e){
    if(/^\d+번/.test(e.message))return fallback(e.message)
    return fallback('사진을 읽거나 AI 배경 분리를 실행할 수 없습니다. 파일 형식과 사진 크기를 확인하세요.')
  }
}
