import {ShapeUtils,Vector2} from '../../t.js'

// 겉면에서 짝이 없던 모서리를 반대 방향으로 이어 닫는다.
// 한 꼭짓점에서 두 고리가 만날 때에도 서로 다른 고리로 분리한다.
function rings(edges){
  const outgoing=new Map(),loops=[]
  for(const [a,b] of edges){
    if(!outgoing.has(a.p))outgoing.set(a.p,[])
    outgoing.get(a.p).push([a,b])
  }
  for(const [start,es] of outgoing)while(es.length){
    const path=[],at=new Map()
    let p=start
    while(outgoing.get(p)?.length){
      const [a,b]=outgoing.get(p).pop()
      at.set(p,path.length);path.push(a);p=b.p
      if(!at.has(p))continue
      const ring=path.splice(at.get(p))
      for(const v of ring)at.delete(v.p)
      if(ring.length>=3)loops.push(ring)
    }
  }
  return loops
}
const axes=['x','y','z']
function project(ring){
  // 면적 벡터의 가장 큰 성분 방향으로 투영한다.
  const normal=axes.map((_,i)=>{
    const x=axes[(i+1)%3],y=axes[(i+2)%3]
    return ring.reduce((s,{p},j)=>{
      const q=ring[(j+1)%ring.length].p
      return s+p[x]*q[y]-p[y]*q[x]
    },0)
  })
  const axis=normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)))
  const x=axes[(axis+1)%3],y=axes[(axis+2)%3],z=axes[axis]
  const plane=ring.every(v=>v.p[z]===ring[0].p[z])?ring[0].p[z]:null
  return {ring,axis,plane,area:normal[axis],xy:ring.map(v=>new Vector2(v.p[x],v.p[y])),holes:[]}
}
function contains(poly,p){
  let inside=false
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j]
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside
  }
  return inside
}
// 단면 안에 온전히 들어가는 원을 찾아 안쪽 한 단만 부풀린다.
// 중심에서 가장 가까운 변까지의 거리로 제한해 오목한 곳의 장갑을 넘지 않는다.
function socket(ring,xy,area){
  const center=xy.reduce((s,q)=>s.add(q),new Vector2()).divideScalar(xy.length)
  if(!contains(xy,center))return
  let r=Infinity
  xy.forEach((p,i)=>{
    const d=xy[(i+1)%xy.length].clone().sub(p)
    const t=Math.max(0,Math.min(1,center.clone().sub(p).dot(d)/d.lengthSq()))
    r=Math.min(r,d.multiplyScalar(t).add(p).distanceTo(center))
  })
  if(!(r>0))return
  const inner=Array.from({length:8},(_,j)=>{
    const t=j*Math.PI/4
    return center.clone().add(new Vector2(Math.cos(t),Math.sin(t)).multiplyScalar(.68*r))
  })
  const faces=ShapeUtils.triangulateShape(xy,[inner])
  if(faces.length!==ring.length+inner.length)return
  const raised=(q,h,rim)=>({p:{x:q.y,y:ring[0].p.y+Math.sign(area)*h*r,z:q.x},rim})
  const top=raised(center,.74,ring)
  const verts=ring.concat(inner.map(q=>{
    const k=xy.reduce((k,v,i)=>v.distanceToSquared(q)<xy[k].distanceToSquared(q)?i:k,0)
    return raised(q,.5,[ring[k]])
  }))
  inner.forEach((_,i)=>faces.push([ring.length+i,ring.length+(i+1)%inner.length,verts.length]))
  verts.push(top)
  return faces.flatMap(([a,b,c])=>[verts[a],verts[area>0?b:c],verts[area>0?c:b]])
}

export function seal(edges,round=false){
  const loops=rings(edges).map(project).sort((a,b)=>Math.abs(b.area)-Math.abs(a.area))
  const triangles=[]
  for(const loop of loops){
    // 같은 평면에서 반대로 도는 내부 경계는 구멍으로 넘긴다.
    const parent=loop.plane===null?null:loops.findLast(other=>other.axis===loop.axis&&other.plane===loop.plane&&
      Math.abs(other.area)>Math.abs(loop.area)&&contains(other.xy,loop.xy[0]))
    if(parent&&!parent.inner&&parent.area*loop.area<0){
      parent.holes.push(loop);loop.inner=true
    }
  }
  for(const {ring,area,xy,holes,inner,axis,plane} of loops){
    if(inner)continue
    if(round&&axis===1&&plane!==null&&!holes.length&&ring.length>=8){
      const dome=socket(ring,xy,area)
      if(dome){
        for(const v of dome)triangles.push(v)
        continue
      }
    }
    const verts=ring.concat(...holes.map(h=>h.ring))
    const faces=ShapeUtils.triangulateShape(xy,holes.map(h=>h.xy))
    if(faces.length===verts.length+2*holes.length-2){
      for(const [a,b,c] of faces)triangles.push(verts[a],verts[area>0?b:c],verts[area>0?c:b])
    }else{
      // 여러 절단면이 만나 투영에서 겹치거나 일직선인 점이 생겨도 모든 변을 막는다.
      for(const rim of [ring,...holes.map(h=>h.ring)]){
        const p={}
        for(const k of axes)p[k]=rim.reduce((s,v)=>s+v.p[k],0)/rim.length
        const center={p,rim}
        rim.forEach((a,i)=>triangles.push(a,rim[(i+1)%rim.length],center))
      }
    }
  }
  return triangles
}
