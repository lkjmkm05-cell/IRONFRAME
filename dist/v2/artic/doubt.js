// 자동으로 정한 관절 가운데 사람에게 물어볼 곳만 고른다. 잘 맞은 기체에는 묻지 않는다.
// 기준은 정답을 아는 합성 체형 14종과 실제 로봇 4대, 그 팔을 일부러 붙이거나 자른 형상에서 정했다.
import {bodySections} from './fit.js'
const sides=['R','L'],most=4

export function doubts(packed,rig){
  const {pins,height,cuts,anatomy}=rig,{rows,floor,step}=bodySections(packed,rig),out=[],arms={}
  const row=y=>rows[Math.min(rows.length-1,Math.max(0,Math.floor((y-floor)/step)))]
  const ask=(key,why)=>{if(!rig.checked?.includes(key)&&!out.some(d=>d.key===key))out.push({key,why})}
  const off=key=>!row(pins[key][1]).spans.some(b=>b.left<=pins[key][0]&&b.right>=pins[key][0])
  for(const s of sides){
    const [x,,z]=pins['hand'+s],end=cuts[s].end+1.6*step,near=.2*cuts[s].armWidth
    // 진짜 손끝 아래는 비어 있다. 아래로 계속 이어지면 팔이 몸이나 다리에 붙은 곳에서 끊긴 것이다.
    let below=0
    for(let k=2;k<10;k++)if(row(end-k*step).spans.some(b=>b.left<x&&b.right>x&&b.back<z+near&&b.front>z-near))below++
    arms[s]={reach:(pins['arm'+s][1]-end)/height,joined:below>=4}
  }
  const long=Math.max(arms.R.reach,arms.L.reach)
  for(const s of sides){
    const {reach,joined}=arms[s]
    if(anatomy?.joinedArms&&!anatomy.freed?.includes(s)){
      for(const k of ['arm','hand'])ask(k+s,'팔이 몸에 붙어 보여 자리를 짐작했습니다.')
      continue
    }
    if(reach<.18||off('arm'+s))ask('arm'+s,'팔이 시작되는 곳을 잘 찾지 못했습니다.')
    if(joined)ask('hand'+s,'손이 몸이나 다리에 붙어 보입니다.')
    else if(reach<.235)ask('hand'+s,'팔이 너무 짧게 잡혔습니다.')
    else if(reach<.82*long)ask('hand'+s,'반대쪽 팔과 길이가 다릅니다.')
    else if(off('hand'+s))ask('hand'+s,'점이 기체에서 벗어나 있습니다.')
  }
  if(!anatomy?.skirt)for(const s of sides)for(const k of ['thigh','foot'])if(off(k+s))ask(k+s,'점이 기체에서 벗어나 있습니다.')
  return out.slice(0,most)
}
