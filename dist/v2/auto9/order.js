import {angles,inspectAlignment} from './guard.js'
import {problem} from '../auto/checks.js'
import {orbit} from './orbit.js'

const identity=Array.from({length:9},(_,i)=>i)
export const reorder=(items,order)=>order.map(i=>items[i])
export function candidates(){
  const list=[{order:[0,7,6,5,4,3,2,1,8],message:'2~8번 사진의 회전 순서를 뒤집었습니다.'}]
  for(let j=1;j<8;j++){
    const order=identity.map(i=>i===8?i:(i+j)%8)
    list.push({order,message:(j+1)+'번 사진을 정면에 놓고 둘레 사진의 순서를 바로잡았습니다.'})
  }
  for(let i=0;i<9;i++)for(let j=i+1;j<9;j++){
    const order=identity.slice()
    order[i]=j;order[j]=i
    list.push({order,message:(i+1)+'번과 '+(j+1)+'번 사진의 순서를 바꿨습니다.'})
  }
  return list
}

export function scaled(v){
  if(!v)return null
  const scale=Math.min(1,224/Math.max(v.width,v.height))
  const width=Math.round(v.width*scale),height=Math.round(v.height*scale),mask=new Uint8Array(width*height)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)
    mask[y*width+x]=v.mask[Math.floor((y+.5)*v.height/height)*v.width+Math.floor((x+.5)*v.width/width)]
  return {mask,width,height,focal:v.focal}
}
export function errors(views,solved){
  const scale=1024/Math.max(...views.filter(Boolean).map(v=>Math.max(v.width,v.height)))
  const values=solved.map(s=>s?s.error*scale:0)
  return {peak:Math.max(...values),score:Math.hypot(...values),values}
}

function rank(views,exclude,progress,solve){
  const small=views.map(scaled)
  const list=[{order:identity},...candidates()].filter(c=>exclude<0||c.order[exclude]===exclude)
  for(const [i,c] of list.entries()){
    const ordered=reorder(small,c.order)
    try{
      const solved=solve(ordered,{exclude,rounds:7,quick:true})
      const drift=angles(solved).reduce((m,a)=>a?Math.max(m,a.yaw,a.tilt,a.roll):m,0)
      c.score=Math.hypot(errors(ordered,solved).score,Math.max(0,drift-12))
    }catch{c.score=Infinity}
    progress?.((i+1)/list.length)
  }
  return list.sort((a,b)=>a.score-b.score)
}
// 각도 이탈도 정렬 실패다. 둘레가 밀리면 윗면이 45도 회전해서 잔차만 작아질 수 있다.
function reliable(views,solved){
  return errors(views,solved).peak<=8&&!angles(solved).some(v=>v?.outlier)
}
export function decisive([first,second]){
  return !!first?.message&&Number.isFinite(first.score)&&
    first.score+3<second.score&&first.score<.75*second.score
}
function doubt(slots){
  const numbers=[...new Set(slots)].sort((a,b)=>a-b)
  const message=numbers.join('·')+'번 사진의 순서나 촬영 각도를 확인하세요. 1번은 정면, 2번은 기체가 오른쪽을 향하게, 9번은 위에서 앞쪽이 화면 아래를 향하게 찍으세요.'
  return Object.assign(Error(message),{issues:numbers.map(slot=>({slot,code:'order',label:'순서 확인',message}))})
}

export function align(views,exclude=-1,progress,solve=orbit){
  const solved=solve(views,{exclude,progress:t=>progress?.('정렬',t)})
  if(reliable(views,solved))return {views,solved,order:identity}
  const ranked=rank(views,exclude,t=>progress?.('순서 검사',t),solve)
  const best=ranked[0]
  if(decisive(ranked)){
    const ordered=reorder(views,best.order)
    const refit=solve(ordered,{exclude,progress:t=>progress?.('재정렬',t)})
    if(reliable(ordered,refit))return {views:ordered,solved:refit,...best}
  }
  const {suspects,checks}=inspectAlignment(views,solved,.68)
  // 순서를 고칠 근거가 없고 전경 자체가 불량할 때만 한 장 제외를 검토한다.
  if(exclude<0&&suspects.length===1&&!best.message){
    const i=suspects[0],v=views[i]
    if(v.audit?.unresolved||v.audit?.uncertain||checks[i].conflict){
      const refit=solve(views,{exclude:i})
      if(reliable(views,refit))return {views,solved:refit,order:identity,issue:problem(i+1,'alignment')}
    }
  }
  const suspect=ranked.slice(0,2).flatMap(c=>c.order.flatMap((v,i)=>i!==v?[i+1]:[]))
  if(!best.message){
    const {values}=errors(views,solved)
    values.forEach((v,i)=>{if(v>8||checks[i]?.reasons.length)suspect.push(i+1)})
  }
  throw doubt(suspect)
}
