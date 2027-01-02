// 다리가 갈라지는 높이 아래로 늘어진 허리 장갑을 찾는다.
// 절단면에 매달려 있으면서 발까지 이어지지 않은 덩어리다. 같은 쪽에 발까지 이어진
// 다리가 확인될 때만 옮긴다. 다리가 중간에서 끊긴 복원에서 허벅지를 떼지 않기 위해서다.
// 꼬리는 발 높이까지 내려와도 두 다리 사이를 지난다. 양쪽에 다리가 따로 있으면 꼬리도 옮긴다.
// faces는 {ids:[꼭짓점 번호], x, y:가장 낮은 높이, touch:절단면에 닿음}의 배열이다.
export function hanging(faces,{axis,foot}){
  const parent=new Map()
  const find=i=>{
    let r=i
    while(parent.get(r)!==r)r=parent.get(r)
    while(parent.get(i)!==r){const next=parent.get(i);parent.set(i,r);i=next}
    return r
  }
  for(const {ids} of faces){
    for(const i of ids)if(!parent.has(i))parent.set(i,i)
    const a=find(ids[0])
    for(const i of ids)parent.set(find(i),a)
  }
  const groups=new Map()
  faces.forEach((f,i)=>{
    const k=find(f.ids[0])
    if(!groups.has(k))groups.set(k,{list:[],x:0,left:Infinity,right:-Infinity,y:Infinity,touch:false})
    const g=groups.get(k)
    g.list.push(i);g.x+=f.x;g.left=Math.min(g.left,f.x);g.right=Math.max(g.right,f.x);g.y=Math.min(g.y,f.y);g.touch||=f.touch
  })
  const leg={},all=[...groups.values()]
  for(const g of all){
    g.side=g.x/g.list.length<axis?'R':'L'
    g.leg=g.touch&&g.y<=foot[g.side]
    g.across=g.left<axis&&g.right>axis
  }
  if(['R','L'].every(s=>all.some(g=>g.leg&&!g.across&&g.side===s)))for(const g of all)if(g.across)g.leg=false
  for(const g of all)if(g.leg)leg[g.side]=true
  const out=new Set()
  for(const g of all)if(g.touch&&!g.leg&&leg[g.side])for(const i of g.list)out.add(i)
  return out
}
