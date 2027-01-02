// Pure state helpers for the nine-photo flow. No DOM, so node can test them.
export const slots=[
  '정면','오른쪽 앞','오른쪽 옆','오른쪽 뒤','뒷면','왼쪽 뒤','왼쪽 옆','왼쪽 앞','윗면'
]

// Phones number their shots, so 2.jpg must come before 10.jpg.
const byName=(a,b)=>a.name.localeCompare(b.name,'en',{numeric:true,sensitivity:'base'})

// One file aimed at a slot replaces it. A batch of nine is a complete new set.
// Smaller batches fill the empty slots in capture order.
export function place(current,files,at=-1){
  const next=Array.from({length:9},(_,i)=>current[i]||null)
  const list=[...files]
  if(at>=0){
    if(list.length)next[at]=list[0]
    return {photos:next,ignored:Math.max(0,list.length-1)}
  }
  list.sort(byName)
  if(list.length>=9)return {photos:list.slice(0,9),ignored:list.length-9}
  for(let i=0;i<9&&list.length;i++)if(!next[i])next[i]=list.shift()
  return {photos:next,ignored:list.length}
}
// Walking round the other way keeps the front and overhead shots in place.
export const reverse=p=>[p[0],...p.slice(1,8).reverse(),p[8]]

const stages={
  '모델':[0,.1],'누끼':[.1,.3],'정렬':[.3,.5],'빠진 부품':[.5,.55],'순서 검사':[.55,.57],'정렬 검사':[.55,.57],'재정렬':[.57,.68],'맞춤':[.57,.6],
  '윤곽 교차':[.68,.86],'메시':[.86,.93],'색상 투영':[.93,.98]
}
// Stages can be skipped and report their own fractions. Never move backwards.
export function overall(previous,stage,fraction=0){
  const range=stages[stage]
  if(!range)return previous
  const t=Math.min(1,Math.max(0,Number(fraction)||0))
  return Math.max(previous,range[0]+(range[1]-range[0])*t)
}

// 뒷머리를 만드는 단계가 전체에서 차지하는 시간
const rearStages={'배경':[0,.04],'자리':[.04,.13],'깊이':[.13,.37],'맞춤':[.37,.52],'목 둘레':[.52,.88],'다듬기':[.88,1],'무늬':[.52,.8],'색':[.8,1]}
export const rearSlots=['바로 뒤','오른쪽 뒤','왼쪽 뒤','더 위에서']
export function rearOverall(previous,stage,fraction=0){
  const [a,b]=rearStages[stage]??[0,0]
  return Math.max(previous,a+(b-a)*Math.min(1,Math.max(0,Number(fraction)||0)))
}
// 네 칸에 이름 순서로 채운다. 네 장을 한 번에 고르면 모두 바꾼다.
export function placeRear(current,files,at=-1){
  const next=current.slice(),list=[...files]
  if(at>=0&&list.length===1){next[at]=list[0];return next}
  list.sort(byName)
  if(list.length>=4)return list.slice(0,4)
  for(let i=0;i<4&&list.length;i++)if(!next[i])next[i]=list.shift()
  return next
}
// 뒷머리 계산에 넘길 자료. 윗면 사진은 쓰지 않는다.
export function rearInput({packed,labels,rig},{summary,photos},files){
  const views=summary.scores.map(({slot,matrix,eye},i)=>({slot,matrix,eye,...photos[i]})).filter(v=>v.slot<9)
  return {packed,labels,rig,views,files,mm:summary.scores.find(s=>s.mm>0)?.mm}
}

// Knee sockets are cut from the thigh and shin, so combat needs both pairs.
// 스커트뿐인 기체는 다리 대신 골반에 모두 붙어 있다.
const needed=['chest','thighR','shinR','footR','thighL','shinL','footL'],legless=['chest','root']
export function blockers(rig,labels){
  const used=new Set(labels)
  return {
    missing:(rig.anatomy?.skirt?legless:needed).filter(k=>!used.has(rig.keys.indexOf(k))),
    stride:!(rig.stride>0)
  }
}
// 하체와 몸통을 무엇으로 알아봤는지 따로 알린다. 보통 체형이면 알릴 것이 없다.
export const bodyNote=({anatomy:a})=>[a?.skirt&&'다리 없는 기체로 알아봤습니다. 걷는 대신 떠서 움직입니다.',
  a?.round&&'허리와 목이 없는 둥근 몸으로 알아봤습니다.'].filter(Boolean).join(' ')
// A robot without wings or skirt plates leaves those parts empty. Combat
// partitions by key and rejects empty groups, so drop them with their covers.
export function compact(rig,labels){
  const used=new Set(labels),index=new Map()
  const keys=rig.keys.filter((k,i)=>used.has(i)&&index.set(i,index.size))
  return {
    rig:{...rig,keys,covers:Object.fromEntries(Object.entries(rig.covers).filter(([k])=>keys.includes(k)))},
    labels:labels.map(i=>index.get(i))
  }
}
// 저장할 때 뺀 빈 파츠의 이름을 되살려 관절을 옮긴 뒤 다시 나눌 수 있게 한다.
export function complete(rig,labels){
  const keys=[...new Set([...Object.keys(rig.pins),'guardR','guardL',...rig.keys])]
  const index=rig.keys.map(k=>keys.indexOf(k))
  return {rig:{...rig,keys},labels:Uint8Array.from(labels,i=>index[i])}
}
// The same advice for several photos becomes one line with their numbers.
export function merge(warnings){
  const groups=new Map()
  for(const line of warnings){
    const [,number,rest]=line.match(/^(\d+)번 (.*)$/s)||[null,null,line]
    if(!groups.has(rest))groups.set(rest,[])
    if(number)groups.get(rest).push(number)
  }
  return [...groups].map(([rest,ids])=>ids.length?ids.join('·')+'번 '+rest:rest)
}

// 파일을 바꾸거나 모두 비우면 이전 요청 번호는 더 이상 유효하지 않다.
export function inspections(){
  let next=0,entries=[]
  return {
    set(files){
      const previous=entries.slice()
      entries=files.map(file=>{
        if(!file)return null
        const found=previous.findIndex(v=>v?.file===file)
        return found<0?{file,id:++next,info:{pending:true}}:previous.splice(found,1)[0]
      })
      return entries
    },
    accept({id,info}){
      const entry=entries.find(e=>e?.id===id)
      if(!entry?.info.pending)return false
      entry.info=info
      return true
    }
  }
}
export const originals=(files,images)=>images.map(({slot,mask,width,height})=>({file:files[slot-1],mask,width,height}))
export const baseBattle=step=>({base:true,back:step==='restore'||step==='photos'?step:'photos'})
