import {keys,defaults,dimensions} from './shape.js'

export function fallback(cause){
  const reasons=Object.fromEntries(keys.map(key=>[key,'확인 불가']))
  return {values:{...defaults},reasons,cause}
}

const explanations=[
  [['범위 끝'],'맞춘 값이 조절할 수 있는 범위의 끝에 닿아 기본 비율을 썼습니다.'],
  [['윤곽 부족','사진별 편차'],'사진에서 확인하기 어려워 기본 비율을 썼습니다.'],
  [['윤곽 개선 없음'],'기본 비율과 차이가 뚜렷하지 않아 그대로 두었습니다.']
]

export function status({reasons}){
  if(!keys.some(k=>reasons[k]))return '사진에 맞춰 비율을 조절했습니다.'
  const lines=[]
  for(const [group,description] of explanations){
    const names=keys.filter(k=>group.includes(reasons[k])).map(k=>dimensions[k][0])
    if(!names.length)continue
    const particle=(names.at(-1).at(-1).charCodeAt(0)-0xac00)%28?'은':'는'
    lines.push(names.join(', ')+particle+' '+description)
  }
  return lines.join('\n')||'사진에서 비율을 확인하지 못해 기본 기체로 준비했습니다.'
}

export function colorStatus({count,total}){
  if(!count)return '사진에서 색을 확인하지 못해 기본 색을 썼습니다.'
  if(count===total)return '사진의 색을 입혔습니다.'
  return '사진의 색을 입혔습니다. 확인하지 못한 '+(total-count)+'곳은 기본 색을 썼습니다.'
}
