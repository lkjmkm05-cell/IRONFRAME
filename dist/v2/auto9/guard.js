import {carve} from '../reconstruction/visual-hull.js'
import {orbit} from './orbit.js'

const degrees=x=>Math.abs(Math.atan2(Math.sin(x),Math.cos(x)))*180/Math.PI
function median(values){
  const a=values.slice().sort((x,y)=>x-y)
  return (a[a.length>>1]+a[(a.length-1)>>1])/2
}

// 윗면은 머리 바로 위에서 찍기 어렵다. 앞쪽으로 38도까지 비스듬히 내려다본 사진도 윗면의 모양을 알려 준다.
// 화면 안에서 돌아간 정도는 촬영 순서를 뜻하므로 둘레와 같은 기준을 쓴다.
const lean=38
// 윤곽이 모두 맞을 때만 쓰는 넉넉한 기준이다(ease.js).
export const eased={ring:30,top:58}
// 사진끼리 생김새가 달라 윤곽을 밀어 맞춘 묶음은 각도도 그만큼 흔들린다.
export const loosened={ring:40,top:58}

// Compare the estimated ring with the capture protocol, using the peer
// elevation rather than assuming that the camera was exactly level.
export function angles(solved,loose){
  const ring=solved.slice(0,-1)
  const pitch=median(ring.filter(Boolean).map(s=>s.params[4]))
  const spacing=2*Math.PI/ring.length
  return solved.map((s,i)=>{
    if(!s)return null
    const [,,,a,e,r]=s.params,top=i===ring.length
    // At the pole, roll and azimuth describe one image-plane rotation.
    const yaw=top?degrees(a+r):degrees(a+i*spacing)
    const tilt=degrees(e-(top?Math.PI/2:pitch)),roll=top?0:degrees(r),half=loose?.ring??degrees(spacing)/2
    return {yaw,tilt,roll,outlier:Math.max(yaw,roll)>half||tilt>(top?loose?.top??lean:half)}
  })
}

// Coarse, unbiased leave-one-out test. Count only samples which *all*
// other silhouettes support. Never use a coarse sample to fill a fine cell.
export function conflicts(views,extent,size=68){
  const veto=new Int8Array(size**3).fill(-1)
  for(const [i,v] of views.entries()){
    const field=carve([v],{size,extent})
    for(let j=0;j<field.length;j++)if(field[j]<=0)veto[j]=veto[j]===-1?i:-2
  }
  const alone=views.map(()=>0)
  let common=0
  for(const i of veto){
    if(i===-1)common++
    else if(i>=0)alone[i]++
  }
  return {common,alone}
}

// 빠진 사진도 각도 계산에서는 원래 자리를 유지한다. 충돌 통계는 참여한 사진끼리만 구한다.
export function inspectAlignment(views,solved,extent,loose){
  const projected=views.map((v,i)=>({...v,...solved[i]}))
  const offsets=angles(solved,loose)
  const {common,alone}=conflicts(projected.filter((_,i)=>solved[i]),extent)
  const typical=median(alone)
  let slot=0
  const checks=views.map((v,i)=>{
    if(!solved[i])return null
    const count=alone[slot++]
    const reasons=[]
    if(v.audit?.unresolved)reasons.push('전경 누락 지속')
    if(offsets[i].outlier)reasons.push('카메라 각도 이탈')
    // A unique view of a gap is valid evidence. Only distrust an extreme
    // veto if an independent reliability check also fails.
    const conflict=count>Math.max(4*typical,.10*common)&&
       (solved[i].error>v.height*.01||v.audit?.uncertain)
    if(conflict)reasons.push('다른 모든 시점과 큰 윤곽 충돌')
    return {offset:offsets[i],alone:count,conflict,reasons}
  })
  const suspects=checks.flatMap((c,i)=>c?.reasons.length?[i]:[])
  return {projected,checks,common,suspects}
}

export function guard(views,solved,extent,progress,loose){
  const {projected,checks,common,suspects}=inspectAlignment(views,solved,extent,loose)
  const missing=solved.indexOf(null)
  if(suspects.length>1||missing>=0&&suspects.length){
    const numbers=missing<0?suspects:[missing,...suspects]
    throw Object.assign(Error('정렬 검사 실패. '+numbers.map(i=>(i+1)+'번 '+(checks[i]?.reasons.join(', ')||'제외')).join(' / ')),{numbers})
  }
  if(missing>=0){
    const carving=projected.filter((_,i)=>i!==missing).map(v=>({...v,confidence:1}))
    return {projected,carving,alignment:{checks,common,excluded:missing+1}}
  }
  const exclude=suspects[0]??-1
  if(exclude>=0){
    const refit=orbit(views,{exclude,progress})
    const other=angles(refit,loose).findIndex(a=>a?.outlier)
    if(other>=0)throw Error((exclude+1)+'번 제외 후 '+(other+1)+'번 카메라 각도도 촬영 순서와 다릅니다.')
    // 진단 번호는 그대로 두고 복원 단계에서 제외한 시점을 걸러 낸다.
    refit.forEach((s,i)=>Object.assign(projected[i],s??{confidence:0}))
  }
  const trusted=projected.filter((_,i)=>i!==exclude)
  // After rejection, require positive unexpanded silhouettes in every
  // remaining view. No voting on normal captures and no hole filling.
  const carving=exclude<0?trusted:trusted.map(v=>({...v,confidence:1}))
  return {projected,carving,alignment:{checks,common,excluded:exclude<0?null:exclude+1}}
}
