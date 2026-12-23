// The extraction and mirroring steps can reverse winding. Use containment
// instead: even-depth contours are solids, odd-depth contours are holes.
function inside([x,y],loop){
 let hit=false
 for(let i=0,j=loop.length-1;i<loop.length;j=i++){
  const [a,b]=loop[i],[c,d]=loop[j]
  if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))hit=!hit
 }
 return hit
}
function area(loop){
 return Math.abs(loop.reduce((sum,[x,y],i)=>{
  const [a,b]=loop[(i+1)%loop.length]
  return sum+x*b-y*a
 },0))
}
export function shells(paths){
 const nodes=paths.filter(p=>p.length>=3).map(loop=>({loop,area:area(loop),holes:[],solid:true})).filter(n=>n.area).sort((a,b)=>b.area-a.area)
 const groups=[]
 for(let i=0;i<nodes.length;i++){
  const node=nodes[i]
  for(let j=i-1;j>=0;j--){
   const parent=nodes[j]
   if(!inside(node.loop[0],parent.loop))continue
   node.solid=!parent.solid
   if(parent.solid)parent.holes.push(node.loop)
   break
  }
  if(node.solid)groups.push(node)
 }
 return groups
}
// Find rows with more than one occupied span, including near a fork tip.
export function splitRows(paths){
 if(paths.length>1)return true
 const loop=paths[0]||[]
 const ys=[...new Set(loop.map(p=>p[1]))].sort((a,b)=>a-b)
 const ids=new Map(ys.map((v,i)=>[v,i])),events=new Int32Array(ys.length)
 for(let i=0;i<loop.length;i++){
  const a=ids.get(loop[i][1]),b=ids.get(loop[(i+1)%loop.length][1])
  events[Math.min(a,b)]++;events[Math.max(a,b)]--
 }
 let open=0
 for(const delta of events)if((open+=delta)>2)return true
 return false
}
