import {angles,inspectAlignment} from './guard.js'
import {problem} from '../auto/checks.js'
import {orbit} from './orbit.js'
import {lens} from './lens.js'
import {ease,loosen} from './ease.js'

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
// 메신저로 받았거나 편집한 사진에는 렌즈 정보가 없다. 배율을 잘못 잡으면 순서가 맞아도 윤곽이 어긋나며,
// 날개처럼 몸에서 멀리 나온 부품이 클수록 심하다. 배율을 바꿔 가며 짧게 정렬해 윤곽이 가장 잘 맞는 값을 찾는다.
const zooms=[20,24,28,32,37,43,50,58,68,80,95]
export function zoomed(views,exclude=-1,solve=orbit){
  const small=views.map(scaled)
  const scores=zooms.map(mm=>{
    const trial=small.map(v=>v&&{...v,focal:lens(v.width,v.height,mm)})
    try{return errors(trial,solve(trial,{exclude,rounds:24,quick:true})).score}catch{return Infinity}
  })
  const best=Math.min(...scores),i=scores.indexOf(best)
  if(!Number.isFinite(best)||Math.max(...scores)-best<1)return null
  // 가장 좋은 값과 그 양옆을 지나는 포물선의 꼭짓점을 쓴다. 눈금은 거의 같은 비율로 벌어져 있다.
  let shift=0
  if(i&&i<zooms.length-1&&Number.isFinite(scores[i-1]+scores[i+1])){
    const bend=scores[i-1]-2*best+scores[i+1]
    if(bend>0)shift=(scores[i-1]-scores[i+1])/(2*bend)
  }
  const mm=zooms[i]*Math.pow(zooms[i+Math.sign(shift)]/zooms[i],Math.abs(shift))
  return views.map(v=>v&&{...v,mm,guessed:true,focal:lens(v.width,v.height,mm)})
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
      // 윗면의 기울기는 순서와 관계없이 사진마다 다르므로 허용한 만큼 뺀다.
      const drift=angles(solved).reduce((m,a,i)=>a?Math.max(m,a.yaw,i===8?a.tilt-16:a.tilt,a.roll):m,0)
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
  // 디코더는 렌즈 정보가 없는 사진의 mm을 null로 둔다. 한 장이라도 있으면 같은 카메라로 찍은 것으로 본다.
  const active=views.filter((v,i)=>v&&i!==exclude),known=active.find(v=>v.mm>0)?.mm
  const blank=active.length>0&&active.every(v=>v.mm===null)
  if(blank)views=zoomed(views,exclude,solve)??views
  else if(known&&active.some(v=>v.mm===null))
    views=views.map(v=>v?.mm===null?{...v,mm:known,guessed:true,focal:lens(v.width,v.height,known)}:v)
  const solved=solve(views,{exclude,progress:t=>progress?.('정렬',t)})
  if(reliable(views,solved))return {views,solved,order:identity}
  // 잘라 낸 사진은 렌즈 정보가 남아 있어도 배율이 달라진다.
  if(known){
    const other=zoomed(views,exclude,solve),refit=other&&solve(other,{exclude})
    if(refit&&reliable(other,refit))return {views:other,solved:refit,order:identity}
  }
  const ranked=rank(views,exclude,t=>progress?.('순서 검사',t),solve)
  const best=ranked[0]
  if(decisive(ranked)){
    let ordered=reorder(views,best.order)
    // 틀린 순서로 추정한 배율은 믿을 수 없다.
    if(blank)ordered=zoomed(ordered,exclude,solve)??ordered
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
  // 바꾼 순서로도 맞지 않으면 각도가 조금 어긋난 사진과 윗면에만 찍힌 부품을 받아들여 본다.
  const other=exclude<0?ease(views,solve):null
  if(other)return {views:other.views,solved:other.solved,order:identity,eased:true,lost:other.lost}
  // 방향은 차례대로 도는데 사진마다 생김새가 조금씩 다르면 사진을 밀어 맞춘다.
  // 생김새가 다르면 순서 점수도 흐려져 정면까지 바꾸려 들 수 있다. 정면은 사람이 가장 확실히 아는 사진이므로 그대로 두고,
  // 나머지 순서를 바꾼 쪽이 훨씬 잘 맞을 때만 그 순서로 해 본다.
  const own=ranked.find(c=>!c.message),rival=ranked.find(c=>c.message&&c.order[0]===0&&c.order[8]===8)
  const swapped=rival&&rival.score+3<own.score&&rival.score<.65*own.score,order=swapped?rival:own
  let placed=swapped?reorder(views,order.order):views
  if(swapped&&blank)placed=zoomed(placed,exclude,solve)??placed
  const loose=(exclude<0||exclude===8)&&loosen(placed,solve,t=>progress?.('맞춤',t))
  if(loose)return {...loose,order:order.order,message:order.message}
  const suspect=ranked.slice(0,2).flatMap(c=>c.order.flatMap((v,i)=>i!==v?[i+1]:[]))
  if(!best.message){
    const {values}=errors(views,solved)
    values.forEach((v,i)=>{if(v>8||checks[i]?.reasons.length)suspect.push(i+1)})
  }
  throw doubt(suspect)
}
