// 절단면이 겉면을 스치면 종이처럼 얇은 조각이 옆 파츠로 썰려 나간다. 파츠가 움직이면 그 자리에 떠 있는 것처럼 보인다.
// 자기 파츠의 본체와 이어지지 않은 얇은 조각을, 잘리기 전에 가장 많이 맞닿아 있던 파츠로 돌려보낸다.
const thin=.0065

// 꼭짓점 번호는 1부터 빈틈없이 매겨져 있다. 같은 점을 쓰는 면을 한 덩어리로 묶는다.
function groups(part,parent){
  const {point,cap}=part,own=point.length
  const at=i=>i<own?point[i]:cap[i-own].p
  const root=i=>{
    while(parent[i]!==i)i=parent[i]=parent[parent[i]]
    return i
  }
  for(let i=0;i<own+cap.length;i++)parent[at(i).id]=at(i).id
  for(let i=0;i<own+cap.length;i+=3){
    const a=root(at(i).id)
    parent[root(at(i+1).id)]=a
    parent[root(at(i+2).id)]=a
  }
  const found=new Map()
  for(let i=0;i<own+cap.length;i+=3){
    const a=at(i),b=at(i+1),c=at(i+2),key=root(a.id)
    let g=found.get(key)
    if(!g)found.set(key,g={part,origin:a,faces:[],caps:[],area:0,volume:0})
    const o=g.origin,x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,u=c.x-a.x,v=c.y-a.y,w=c.z-a.z
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
    g.area+=Math.sqrt(nx*nx+ny*ny+nz*nz)/2
    g.volume+=((a.x-o.x)*nx+(a.y-o.y)*ny+(a.z-o.z)*nz)/6
    if(i<own)g.faces.push(i)
    else g.caps.push(i-own)
  }
  return [...found.values()]
}

// parts는 {point:[꼭짓점], cap:[뚜껑 꼭짓점], face:[꼭짓점마다 원래 면]}을 담은 목록이다. 손으로 칠한 면은 옮기지 않는다.
export function slivers(parts,height,manual=new Set()){
  const moves=[],loose=[],parent=[]
  for(const part of parts)if(part.point.length){
    const list=groups(part,parent)
    if(list.length<2)continue
    const main=list.reduce((a,b)=>b.area>a.area?b:a)
    for(const g of list)if(g!==main&&g.caps.length&&2*Math.abs(g.volume)<thin*height*g.area&&
      !g.faces.some(i=>manual.has(part.face[i])))loose.push(g)
  }
  if(!loose.length)return moves
  // 얇은 조각끼리는 서로의 자리가 될 수 없으므로 표에서 뺀다.
  const votes=new Map(),taken=new Map()
  for(const g of loose){
    const mine=taken.get(g.part)??new Set()
    taken.set(g.part,mine)
    g.ids=new Set()
    for(const i of g.faces){mine.add(i);for(let j=i;j<i+3;j++)g.ids.add(g.part.point[j].id)}
    for(const i of g.caps)for(let j=i;j<i+3;j++)g.ids.add(g.part.cap[j].p.id)
    for(const id of g.ids)votes.set(id,new Set())
  }
  for(const part of parts){
    const mine=taken.get(part)
    for(let i=0;i<part.point.length;i++){
      const seen=votes.get(part.point[i].id)
      if(seen&&!mine?.has(i-i%3))seen.add(part)
    }
  }
  for(const g of loose){
    const count=new Map()
    for(const id of g.ids)for(const p of votes.get(id))if(p!==g.part)count.set(p,(count.get(p)??0)+1)
    const to=[...count].sort((a,b)=>b[1]-a[1])[0]?.[0]
    if(to)moves.push({...g,to})
  }
  return moves
}
