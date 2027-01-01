// 등짐을 깊이로 떼어 낸 뒤 팔 쪽에 남은 부스러기를 찾는다. 팔과 이어지지 않아 팔을 들면 허공에서 따라다닌다.
// faces는 {ids:[꼭짓점 번호]}의 배열이고, 가장 큰 덩어리를 뺀 면의 순번을 돌려준다.
export function stray(faces){
  const parent=new Map()
  const root=i=>{
    let r=i
    while(parent.get(r)!==r)r=parent.get(r)
    while(parent.get(i)!==r){const next=parent.get(i);parent.set(i,r);i=next}
    return r
  }
  for(const {ids} of faces){
    for(const i of ids)if(!parent.has(i))parent.set(i,i)
    for(const i of ids.slice(1))parent.set(root(i),root(ids[0]))
  }
  const groups=new Map()
  faces.forEach(({ids},i)=>{
    const r=root(ids[0])
    if(!groups.has(r))groups.set(r,[])
    groups.get(r).push(i)
  })
  const main=[...groups.values()].reduce((a,b)=>!a||b.length>a.length?b:a,null)
  return new Set([...groups.values()].filter(g=>g!==main).flat())
}
