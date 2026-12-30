import {keys,defaults,dimensions} from './shape.js'

export function fallback(cause){
  const reasons=Object.fromEntries(keys.map(key=>[key,'확인 불가']))
  return {values:{...defaults},reasons,cause}
}

export function status(result){
  const names=keys.filter(k=>result.reasons[k]).map(k=>dimensions[k][0])
  if(!names.length)return '사진에 맞춰 비율을 조절했습니다.'
  if(names.length===keys.length)return '사진에서 비율을 확인하지 못해 기본 기체로 준비했습니다.'
  const particle=(names.at(-1).at(-1).charCodeAt(0)-0xac00)%28?'은':'는'
  return names.join(', ')+particle+' 사진에서 확인하기 어려워 기본 비율을 썼습니다.'
}
