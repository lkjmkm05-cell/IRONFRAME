import {silhouette} from './check.js'

function project(positions,indices,view){
  return silhouette({
    attributes:{position:{count:positions.length/3,getX:i=>positions[3*i],getY:i=>positions[3*i+1],getZ:i=>positions[3*i+2]}},
    index:{count:indices.length,getX:i=>indices[i]}
  },view)
}

// Intersecting silhouettes also leaves phantom volumes in gaps such as the
// one between an arm and the torso. The body alone already explains every
// photograph there. A severed or separate part is needed by several views.
// Tolerate a small demand from one view, which a flaw in its mask can cause.
function phantom(positions,piece,views,covered){
  let needed=0
  return views.every((view,i)=>{
    const pixels=project(positions,piece,view)
    let area=0,only=0,foreground=0
    for(let j=0;j<pixels.length;j++){
      foreground+=view.mask[j]
      if(!pixels[j])continue
      area++
      if(view.mask[j]&&!covered[i][j])only++
    }
    if(only<=.1*area)return true
    return ++needed<2&&only<=.005*foreground
  })
}

// A vertex contact does not attach a surface. Group faces by common
// edges, including all neighbours along a non-manifold edge.
// keepParts가 수이면 전체 면에서 그 비율보다 작은 조각은 남기지 않는다.
export function checkSurface(mesh,step,views=[],keepParts=false){
  const {positions:p,indices:t}=mesh
  const vertices=p.length/3,edges=new Map()
  const parent=Uint32Array.from({length:t.length/3},(_,i)=>i)
  function root(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i
  }
  for(let face=0;face<parent.length;face++){
    for(let k=0;k<3;k++){
      const a=t[3*face+k],b=t[3*face+(k+1)%3]
      const edge=Math.min(a,b)*vertices+Math.max(a,b)
      const neighbour=edges.get(edge)
      if(neighbour===undefined)edges.set(edge,face)
      else parent[root(neighbour)]=root(face)
    }
  }
  const sizes=new Map()
  let body=0
  for(let i=0;i<parent.length;i++){
    const id=root(i)
    sizes.set(id,(sizes.get(id)??0)+1)
    if(sizes.get(id)>(sizes.get(body)??0))body=id
  }
  if(sizes.size<=1)return {mesh,removed:0,phantoms:0}

  // Discard grid-scale specks and pieces that no photograph needs. Do not
  // delete or connect any other piece, however large the main body is.
  const boxes=new Map(),large=new Set(),used=new Uint8Array(vertices)
  const indices=t.filter((v,i)=>{
    const id=root(Math.floor(i/3))
    if(id===body){used[v]=1;return true}
    if(!boxes.has(id))boxes.set(id,{min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]})
    const {min,max}=boxes.get(id)
    for(let k=0;k<3;k++){
      min[k]=Math.min(min[k],p[3*v+k])
      max[k]=Math.max(max[k],p[3*v+k])
      if(max[k]-min[k]>step*3)large.add(id)
    }
    return false
  })
  if(large.size){
    const pieces=new Map([...large].map(id=>[id,[]]))
    t.forEach((v,i)=>pieces.get(root(Math.floor(i/3)))?.push(v))
    const covered=views.map(view=>project(p,indices,view))
    const kept=[]
    for(const piece of pieces.values())if(!(piece.length<keepParts*t.length&&keepParts!==true)&&(!views.length||!phantom(p,piece,views,covered))){
      if(keepParts){for(const v of piece){used[v]=1;kept.push(v)}continue}
      throw Error('형상 검사 실패. 본체와 떨어진 큰 부품이 있어 자동 삭제하거나 연결하지 않았습니다. 배경이 함께 잘렸거나 이음부가 지워진 사진이 있는지 확인하세요.')
    }
    if(kept.length)return select([...indices,...kept],boxes.size-large.size,large.size)
  }
  return select(indices,boxes.size-large.size,large.size)

  function select(indices,removed,phantoms){
  const positions=p.filter((_,i)=>used[Math.floor(i/3)])
  const map=new Uint32Array(vertices)
  let n=0
  for(let i=0;i<vertices;i++)if(used[i])map[i]=n++
  return {mesh:{positions,indices:Uint32Array.from(indices,i=>map[i])},removed,phantoms}
  }
}
