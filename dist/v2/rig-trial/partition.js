// Reorder triangles by the user-authored region map. Vertices and UVs stay
// exactly as reconstructed. A whole triangle belongs to a single rigid part.
export function partition(packed,labels,keys) {
  if (!labels.length||labels.length*24!==packed.length||!packed.every(Number.isFinite)) throw Error('메시와 파츠 수가 일치하지 않습니다.')
  const groups=keys.map(()=>[])
  labels.forEach((id,i)=>{
    if (!groups[id]) throw Error('미지정 삼각형이 있습니다.')
    groups[id].push(i)
  })
  const n=labels.length*9
  return groups.map((ids,k)=>{
    if(!ids.length)throw Error(keys[k]+' 파츠가 비었습니다.')
    function attribute(base,width){
      const a=new Float32Array(width*ids.length)
      ids.forEach((j,i)=>a.set(packed.subarray(base+width*j,base+width*(j+1)),i*width))
      return a
    }
    return {id:keys[k],position:attribute(0,9),normal:attribute(n,9),uv:attribute(2*n,6)}
  })
}
export function boundaries(parts) {
  const known=new Map(), pairs=new Map()
  for(const {position:p,id} of parts) {
    for(let i=0;i<p.length;i+=3){
      const key=p[i]+','+p[i+1]+','+p[i+2]
      const group=known.get(key)
      if(!group){known.set(key,[id]);continue}
      if(group.includes(id))continue
      for(const a of group){
        const pair=a+'|'+id
        if(!pairs.has(pair))pairs.set(pair,{a,b:id,points:[]})
        pairs.get(pair).points.push([p[i],p[i+1],p[i+2]])
      }
      group.push(id)
    }
  }
  return [...pairs.values()]
}
