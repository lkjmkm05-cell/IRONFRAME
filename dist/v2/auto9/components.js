// A vertex contact does not attach a surface. Group faces by common
// edges, including all neighbours along a non-manifold edge.
export function checkSurface(mesh,step){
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
  if(sizes.size<=1)return {mesh,removed:0}

  // Only discard grid-scale specks. Do not delete or connect a distinct
  // large piece, even if the main body has many more triangles.
  const boxes=new Map(),used=new Uint8Array(vertices)
  const indices=t.filter((v,i)=>{
    const id=root(Math.floor(i/3))
    if(id===body){used[v]=1;return true}
    if(!boxes.has(id))boxes.set(id,{min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]})
    const {min,max}=boxes.get(id)
    for(let k=0;k<3;k++){
      min[k]=Math.min(min[k],p[3*v+k])
      max[k]=Math.max(max[k],p[3*v+k])
      if(max[k]-min[k]>step*3)throw Error('형상 검사 실패. 본체와 떨어진 큰 부품이 있어 자동 삭제하거나 연결하지 않았습니다.')
    }
    return false
  })
  const positions=p.filter((_,i)=>used[Math.floor(i/3)])
  const map=new Uint32Array(vertices)
  let n=0
  for(let i=0;i<vertices;i++)if(used[i])map[i]=n++
  return {mesh:{positions,indices:indices.map(i=>map[i])},removed:boxes.size}
}
