// 숫자는 한국어 독음을 따른다. 예) 2는 이, 3은 삼, 6은 육.
export function particle(word,pair){
  const last=String(word).at(-1)
  const final=/\d/.test(last)?'013678'.includes(last):(last.charCodeAt(0)-0xac00)%28!==0
  return word+pair[final?0:1]
}
export const reasons={
  empty:['빈칸','사진이 없습니다. 해당 방향에서 찍은 사진을 넣으세요.'],
  unreadable:['열기 실패','사진을 열 수 없습니다. JPEG로 다시 저장해 넣으세요.'],
  aspect:['비율 다름','사진의 화면 비율이 다릅니다. 같은 방향과 화면 비율로 다시 찍으세요.'],
  dark:['어두움','사진이 너무 어둡습니다. 밝은 곳에서 다시 찍으세요.'],
  bright:['밝음','사진이 너무 밝습니다. 빛을 줄여 다시 찍으세요.'],
  blur:['흔들림','사진이 흔들린 것 같습니다. 같은 자리에서 카메라를 고정하고 다시 찍으세요.'],
  clipped:['잘림','기체가 화면 가장자리에 닿았습니다. 조금 물러나 전체가 나오게 찍으세요.'],
  grazed:['끝 잘림','기체 끝부분이 화면 가장자리에 살짝 닿았습니다. 끝이 조금 짧아질 수 있습니다.'],
  small:['작음','기체가 너무 작습니다. 전체가 보이도록 더 가까이에서 찍으세요.'],
  absent:['인식 실패','기체를 찾지 못했습니다. 장갑과 색이 다른 단색 배경에서 다시 찍으세요.'],
  alignment:['정렬 오류','다른 사진과 윤곽이 맞지 않습니다. 같은 자세로 각도를 확인해 다시 찍으세요.']
}
export function problem(slot,code,other){
  const [label,how]=code==='duplicate'?['중복',other+'번과 같은 사진입니다. 두 칸의 방향을 확인하고 중복된 사진을 바꾸세요.']:reasons[code]
  return {slot,code,label,warning:['dark','bright','blur','grazed'].includes(code),message:slot+'번 '+how}
}
export function inspectSet(rows){
  const sizes=new Map(),hashes=new Map(),issues=[]
  for(const v of rows)if(v?.width){
    const key=v.width+'x'+v.height
    sizes.set(key,(sizes.get(key)||0)+1)
  }
  const common=[...sizes].sort((a,b)=>b[1]-a[1])[0]?.[0]
  rows.forEach((v,i)=>{
    const slot=i+1,add=(code,other)=>issues.push(problem(slot,code,other))
    if(!v)return add('empty')
    if(v.pending||v.unchecked)return
    if(!v.width)return add('unreadable')
    if(v.width+'x'+v.height!==common)add('aspect')
    if(v.hash){
      if(hashes.has(v.hash))add('duplicate',hashes.get(v.hash))
      else hashes.set(v.hash,slot)
    }
    if(v.light<43)add('dark')
    else if(v.light>224)add('bright')
    // 정상인 실제 사진 18장은 .115 이상, ±4픽셀 흔들린 실제·합성 사진은 .097 이하였다.
    else if(v.contrast<12||Math.min(v.x,v.y)<.105)add('blur')
  })
  return issues
}
export function foregroundIssue({width:w,height:h,mask},slot){
  if(!mask||mask.length!==w*h)return problem(slot,'absent')
  let count=0,left=w,right=-1,top=h,bottom=-1
  for(let i=0;i<mask.length;i++)if(mask[i]){
    const x=i%w,y=i/w|0
    count++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
  }
  if(count<30||count>w*h*.92)return problem(slot,'absent')
  // 날개 끝처럼 얇은 부분만 닿았으면 사진 한 장을 통째로 버리는 것보다 그대로 쓰는 편이 낫다.
  let touching=0
  for(let x=0;x<w;x++)touching+=mask[x]+mask[(h-1)*w+x]
  for(let y=0;y<h;y++)touching+=mask[y*w]+mask[y*w+w-1]
  const cut=touching>.02*Math.max(w,h)
  if(cut)return problem(slot,'clipped')
  if(Math.max((right-left+1)/w,(bottom-top+1)/h)<.25||count<w*h*.012)return problem(slot,'small')
  if(touching)return problem(slot,'grazed')
}

export function exclusions(issues){
  const bySlot=new Map()
  for(const issue of issues)if(!issue.warning&&!bySlot.has(issue.slot))bySlot.set(issue.slot,issue)
  if(bySlot.size>1)throw Object.assign(Error([...bySlot.values()].map(v=>v.message).join(' ')),{issues:[...bySlot.values()]})
  return bySlot.values().next().value
}

export const caution=slot=>particle(slot+'번','을를')+' 빼고 8장으로 만듭니다. 모양과 색의 정확도가 낮아질 수 있습니다.'
