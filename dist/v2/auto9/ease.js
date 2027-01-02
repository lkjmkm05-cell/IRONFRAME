// 순서는 맞지만 몇 장의 각도가 어긋났거나 윗면에 다른 사진에는 없는 부품이 찍힌 사진 묶음을 살린다.
// 평소 기준으로 정렬하지 못했을 때만 쓰므로 잘 맞는 사진의 결과는 달라지지 않는다.
import {carve} from '../reconstruction/visual-hull.js'
import {angles,eased,loosened} from './guard.js'
import {settle} from './settle.js'

const limit=8,size=112,extent=.68
const errors=(views,solved)=>{
  const scale=1024/Math.max(...views.filter(Boolean).map(v=>Math.max(v.width,v.height)))
  return solved.map(s=>s?s.error*scale:0)
}
// 둘레는 촬영 순서대로 돌아야 한다. 옆 사진과 너무 가까우면 같은 방향을 두 번 찍은 것이다.
export function turning(solved){
  const a=solved.slice(0,8).map(s=>s.params[3])
  return a.every((v,i)=>{
    const d=v-a[(i+1)%8]+(i===7?2*Math.PI:0)
    return d>.1&&d<1.6
  })
}
const sound=(views,solved,skip)=>Math.max(...errors(views,solved).filter((_,i)=>i!==skip))<=limit&&
  !angles(solved,eased).some((a,i)=>i!==skip&&a?.outlier)&&turning(solved)

// 둘레 여덟 장의 윤곽으로 만든 형상에 들어가지 않는 윗면의 화소를 지운다.
export function fitting(views,solved){
  const top=views[8],{width:w,height:h,mask}=top,m=solved[8].matrix,step=2*extent/(size-1)
  const field=carve(views.slice(0,8).map((v,i)=>({...v,...solved[i],confidence:1})),{size,extent})
  const near=new Uint8Array(w*h),reach=Math.ceil(.02*h)
  for(let n=0;n<field.length;n++){
    if(field[n]<=0)continue
    const x=n%size*step-extent,y=(n/size|0)%size*step-extent,z=(n/size/size|0)*step-extent
    const t=m[3]*x+m[7]*y+m[11]*z+m[15]
    const u=w*.5*(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/t),v=h*.5*(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/t)
    const a=Math.max(0,Math.floor(u-reach)),b=Math.min(w-1,Math.ceil(u+reach))
    for(let q=Math.max(0,Math.floor(v-reach));q<=Math.min(h-1,Math.ceil(v+reach));q+=1)near.fill(1,q*w+a,q*w+b+1)
  }
  const kept=new Uint8Array(w*h)
  let all=0,gone=0
  for(let i=0;i<mask.length;i++)if(mask[i]){all++;if(near[i])kept[i]=mask[i];else gone++}
  return {mask:kept,lost:gone/Math.max(1,all)}
}

// 돌려주는 views는 윗면의 윤곽만 고친 것이다. 맞출 수 없으면 null이다.
export function ease(views,solve){
  if(views.length!==9||views.some(v=>!v))return null
  let best=null
  for(const top of [Math.PI/2,1.1,.75]){
    const solved=solve(views,{top}),e=errors(views,solved)
    const ring=Math.hypot(...e.slice(0,8))
    if(!best||ring<best.ring)best={solved,ring,top}
  }
  if(!turning(best.solved))return null
  if(sound(views,best.solved))return {views,solved:best.solved}
  const {mask,lost}=fitting(views,best.solved)
  if(lost<.002||lost>.12)return null
  const next=views.map((v,i)=>i===8?{...v,mask}:v),solved=solve(next,{top:best.top})
  return sound(next,solved)?{views:next,solved,lost}:null
}

// 여기까지 왔으면 카메라만 옮겨서는 맞지 않는 사진이다. 둘레 여덟 장이 차례대로 도는지만 확인하고 윤곽을 밀어 맞춘다.
// 윗면은 그린 사진마다 기울기가 제각각이라 모양에는 쓰지 않는다.
// 순서가 틀리면 한두 장만 크게 어긋나지 않고 둘레 전체가 크게 어긋난다.
const apart=32,spread=17,left=6,lean=24 // 밀기 전의 가장 큰 어긋남과 평균, 민 뒤에 남은 어긋남(긴 변 1024 기준 화소), 둘레 카메라가 기운 각도
export function loosen(views,solve,progress){
  if(views.length!==9||views.slice(0,8).some(v=>!v))return null
  const solved=solve(views,{exclude:8,progress:t=>progress?.(.5*t)}),e=errors(views,solved)
  if(!turning(solved)||angles(solved,loosened).some(a=>a&&(a.outlier||Math.max(a.tilt,a.roll)>lean))||Math.max(...e)>apart||Math.hypot(...e)/Math.sqrt(8)>spread)return null
  const made=settle(views,solved,{progress:t=>progress?.(.5+.5*t)})
  if(made.rest>left)return null
  const scale=Math.max(views[0].width,views[0].height)/1024
  return {views:made.views,solved:solved.map(s=>s&&{...s,error:made.rest*scale,confidence:1}),eased:true,loose:{before:Math.max(...e),after:made.rest}}
}
