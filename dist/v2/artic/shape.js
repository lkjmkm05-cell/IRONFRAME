// 하체와 몸통의 생김새를 형상에서 따로 알아본다. 한쪽의 판단이 다른 쪽을 바꾸지 않는다.
const ahead=(r,axis)=>r.spans.find(b=>b.left<axis&&b.right>axis)

// 다리가 있으면 발에서 가랑이까지 가운데가 비어 있다. 두 다리를 붙이고 서도 키의 3분의 1보다 넓지 않고,
// 다리 뒤로 망토나 날개가 지나가면 가운데에는 얇은 판만 남는다.
// 바닥 가까이에서 시작해 넓고 속이 찬 덩어리가 길게 이어질 때만 스커트로 본다. 짧은 다리 위의 통통한 몸은 더 높은 데서 시작한다.
export function skirted(rows,{axis,height}){
  const count=rows.length
  let run=0
  for(const r of rows.slice(Math.round(.04*count),Math.round(.5*count))){
    const b=ahead(r,axis),through=r.lines.filter(l=>l.left<=axis&&l.right>=axis)
    const thick=through.length?Math.max(...through.map(l=>l.front))-Math.min(...through.map(l=>l.back)):0
    run=b&&b.w>.38*height&&b.d>.3*height&&thick>.8*b.d?run+1:0
    if(run>=.16*count)return r.i-run<.2*count
  }
  return false
}

// 머리 높이까지 앞뒤와 좌우가 모두 두꺼우면 허리와 목이 없이 머리까지 한 덩어리인 공 모양이다.
export const rounded=(rows,{axis,height})=>rows.slice(Math.round(.72*rows.length),Math.round(.92*rows.length)).every(r=>
  r.spans.some(b=>b.left<axis&&b.right>axis&&b.w>.3*height&&b.d>.3*height))

// 스커트 위에서 가장 잘록한 높이. 여기부터 위가 몸통이다.
export function waistline(rows,{axis,height}){
  const count=rows.length,list=rows.slice(Math.round(.35*count),Math.round(.68*count)).map(r=>({y:r.y,b:ahead(r,axis)})).filter(r=>r.b)
  if(!list.length)return null
  const slim=list.reduce((a,r)=>r.b.w<a.b.w?r:a)
  const near=list.filter(r=>Math.abs(r.y-slim.y)<.06*height).map(r=>r.b.back).sort((a,b)=>a-b)
  return {y:slim.y,back:near[near.length>>1]}
}

// 어깨 장갑의 꼭대기와, 그 사이로 보이는 머리의 반폭. 꼭대기보다 높은 뿔은 모두 머리에 붙는다.
export function crest(rows,{arms,middle,neck,height}){
  const tops=['R','L'].map(s=>{
    let last=arms.at(-1).split[s],y=arms.at(-1).y
    for(const r of rows.slice(arms.at(-1).i+1)){
      // 어깨끼리 이어진 높이를 지나면 다시 바깥쪽 조각만 따라간다.
      const b=s==='R'?r.spans[0]:r.spans.at(-1)
      if(!b||Math.min(b.right,last.right)<=Math.max(b.left,last.left))break
      last=b;y=r.y
    }
    return y
  })
  const top=Math.max(...tops),sides=rows.filter(r=>r.y>neck&&r.y<=top).flatMap(r=>{
    // 머리와 어깨가 떨어져 보이는 높이에서만 사이를 잰다.
    return ahead(r,middle)&&r.spans.length>2?r.spans.filter(b=>b.left>middle||b.right<middle).map(b=>Math.min(Math.abs(b.left-middle),Math.abs(b.right-middle))):[]
  }).filter(v=>v>.1*height)
  return {top:top+height/rows.length,half:sides.length?Math.max(.085*height,Math.min(...sides)-.01*height):.085*height}
}
