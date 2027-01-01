import {classifier,divisions} from './divisions.js'
import {seal} from './seal.js'
import {hanging} from './hanging.js'
import {stray} from './stray.js'
import {slivers} from './slivers.js'

function edge(edges,a,b){
  const i=a.p.id,j=b.p.id
  if(i===j)return
  const k=Math.min(i,j)*4294967296+Math.max(i,j)
  if(!edges.delete(k))edges.set(k,[b,a])
}

// 위치만 공유한다. 같은 모서리라도 아틀라스 조각과 법선은 면마다 다르다.
function crossing(a,b,cap,point){
  if(a.p.id>b.p.id)return crossing(b,a,cap,point)
  const u=a.p,v=b.p,t=u.d/(u.d-v.d)
  const mix=(x,y)=>x+t*(y-x)
  const p=point(Math.fround(mix(u.x,v.x)),Math.fround(mix(u.y,v.y)),Math.fround(mix(u.z,v.z)))
  p.d=0
  if(cap)return {p,a,b,t}
  return {p,nx:mix(a.nx,b.nx),ny:mix(a.ny,b.ny),nz:mix(a.nz,b.nz),u:mix(a.u,b.u),v:mix(a.v,b.v)}
}

// 단면과 한 면이 정확히 겹치면 법선 반대편(물체 내부)에 붙인다.
// 단순히 한쪽으로 몰면 바닥을 스치는 절단에도 두께 없는 조각이 생긴다.
function insidePositive(vs,distance){
  const [a,b,c]=vs.map(v=>v.p)
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,u=c.x-a.x,v=c.y-a.y,w=c.z-a.z
  const t=1e-6/Math.max(1e-16,Math.hypot(x,y,z,u,v,w))
  return distance(a.x-t*(y*w-z*v),a.y-t*(z*u-x*w),a.z-t*(x*v-y*u))>0
}

// 매 단계에서 먼저 양쪽을 막는다. 다음 관절은 앞서 생긴 뚜껑도 같이 자른다.
// 어깨처럼 세 파츠 이상이 만나는 곳을 한 평면에 억지로 투영하지 않는다.
function divide(faces,node,point,output){
  if(!faces.length)return
  if(!node.distance){
    for(const face of faces)output(face,node)
    return
  }
  const edges=new Map()
  let pos=[],neg=[]
  for(const face of faces){
    const {vs,source}=face
    let plus=false,minus=false,on=0
    for(const {p} of vs){
      p.d=node.distance(p.x,p.y,p.z)
      if(p.d>0)plus=true
      else if(p.d<0)minus=true
      else on++
    }
    if(!plus&&(minus||!insidePositive(vs,node.distance))){neg.push(face);continue}
    let right=vs
    if(minus){
      right=[]
      const left=[]
      for(let j=0;j<vs.length;j++){
        const a=vs[j],b=vs[(j+1)%vs.length]
        if(a.p.d>=0)right.push(a)
        if(a.p.d<=0)left.push(a)
        if(a.p.d*b.p.d<0){
          const q=crossing(a,b,source<0,point)
          right.push(q);left.push(q)
        }
      }
      neg.push({vs:left,source});pos.push({vs:right,source})
    }else pos.push(face)
    if(minus||on>=2)for(let j=0;j<right.length;j++){
      const a=right[j],b=right[(j+1)%right.length]
      if(!a.p.d&&!b.p.d)edge(edges,a,b)
    }
  }
  // 허리에 매달린 장갑은 되돌리고, 그 자리의 절단선은 반대 방향 모서리로 지운다.
  if(node.hang){
    const loose=hanging(neg.map(({vs})=>({ids:vs.map(v=>v.p.id),x:vs[0].p.x,y:Math.min(...vs.map(v=>v.p.y)),touch:vs.some(v=>!v.p.d)})),node.hang)
    for(const i of loose){
      const {vs}=neg[i]
      for(let j=0;j<vs.length;j++){
        const a=vs[j],b=vs[(j+1)%vs.length]
        if(!a.p.d&&!b.p.d)edge(edges,a,b)
      }
      pos.push(neg[i])
    }
    neg=neg.filter((_,i)=>!loose.has(i))
  }
  // 팔에서 떨어진 등짐 조각은 등짐으로 돌려보낸다.
  if(node.scraps){
    const loose=stray(pos.map(({vs})=>({ids:vs.map(v=>v.p.id)})))
    for(const i of loose){
      const {vs}=pos[i]
      for(let j=0;j<vs.length;j++){
        const a=vs[j],b=vs[(j+1)%vs.length]
        if(!a.p.d&&!b.p.d)edge(edges,b,a)
      }
      neg.push(pos[i])
    }
    pos=pos.filter((_,i)=>!loose.has(i))
  }
  const lid=seal(edges.values())
  function close(side,vertices){
    for(let j=0;j<vertices.length;j+=3){
      const vs=vertices.slice(j,j+3)
      for(const v of vs)if(!v.p.id)v.p=point(v.p.x,v.p.y,v.p.z)
      side.push({vs,source:-1})
    }
  }
  close(pos,lid)
  const round=node.round||typeof node.yes==='string'&&/^(thigh|shin|arm)/.test(node.yes)
  close(neg,round?seal(Array.from(edges.values(),([a,b])=>[b,a]),true):lid.reverse())
  // 등짐을 떼어 낸 뒤에 남은 팔 윗면만 둥글게 바꾼다.
  if(node.dome!==undefined){
    const flat=pos.filter(({vs,source})=>source<0&&vs.every(({p})=>Math.abs(p.y-node.dome)<1e-6*Math.abs(node.dome)+1e-9)),rim=new Map()
    for(const {vs} of flat)for(let j=0;j<vs.length;j++)edge(rim,vs[(j+1)%vs.length],vs[j])
    if(flat.length){
      const old=new Set(flat)
      pos=pos.filter(f=>!old.has(f))
      close(pos,seal(rim.values(),true))
    }
  }
  divide(pos,node.yes,point,output)
  divide(neg,node.no,point,output)
}

// 조각의 면과 뚜껑을 다른 파츠로 옮긴다. face는 꼭짓점마다 하나씩 있다.
function give(moves){
  const width={position:3,normal:3,uv:2,face:1,point:1},gone=new Map()
  for(const {part,to,faces,caps} of moves){
    if(!gone.has(part))gone.set(part,{faces:new Set(),caps:new Set()})
    for(const i of faces){
      gone.get(part).faces.add(i)
      for(const k in width)for(let j=i*width[k];j<(i+3)*width[k];j++)to[k].push(part[k][j])
    }
    for(const i of caps){gone.get(part).caps.add(i);to.cap.push(...part.cap.slice(i,i+3))}
  }
  for(const [part,{faces,caps}] of gone){
    for(const k in width)part[k]=part[k].filter((_,j)=>{const v=Math.floor(j/width[k]);return !faces.has(v-v%3)})
    part.cap=part.cap.filter((_,j)=>!caps.has(j-j%3))
  }
}

export function cutParts(packed,labels,rig,manual=new Set()){
  if(!labels.length||labels.length*24!==packed.length||!packed.every(Number.isFinite))
    throw Error('메시와 파츠 수가 일치하지 않습니다.')
  const {keys}=rig,region=classifier(rig)
  const parts=new Map()
  function partFor(id){
    // compact는 원래 삼각형의 중심이 하나도 없는 키를 뺀다. 작은 조각은 그래도 남겨야 한다.
    if(!parts.has(id))parts.set(id,{id,position:[],normal:[],uv:[],face:[],point:[],cap:[],edges:new Map()})
    return parts.get(id)
  }
  keys.forEach(partFor)
  const points=new Map(),n=labels.length*9
  let serial=0
  function point(x,y,z){
    const hash=x+37*y+1301*z
    const q=points.get(hash)
    for(let a=q;a;a=a.next)if(a.x===x&&a.y===y&&a.z===z)return a
    const node={x,y,z,next:q,id:++serial,d:0}
    points.set(hash,node)
    return node
  }
  function vertex(i){
    const p=point(packed[i],packed[i+1],packed[i+2])
    return {p,nx:packed[n+i],ny:packed[n+i+1],nz:packed[n+i+2],u:packed[2*n+i/3*2],v:packed[2*n+i/3*2+1]}
  }
  const faces=[],fixed=new Map()
  for(let f=0;f<labels.length;f++){
    const id=keys[labels[f]],a=vertex(f*9),b=vertex(f*9+3),c=vertex(f*9+6)
    if(!id)throw Error('미지정 삼각형이 있습니다.')
    if(manual.has(f)||id!==region((a.p.x+b.p.x+c.p.x)/3,(a.p.y+b.p.y+c.p.y)/3,(a.p.z+b.p.z+c.p.z)/3))
      fixed.set(f,id)
    faces.push({vs:[a,b,c],source:f})
  }
  divide(faces,divisions(rig),point,({vs,source},id)=>{
    const target=fixed.get(source)??id
    const part=partFor(target)
    // 붓은 원래 삼각형의 모든 조각을 옮긴다. 옮긴 자리와 새 경계만 다시 막는다.
    if(target!==id)for(let i=0;i<vs.length;i++){
      const a=vs[i],b=vs[(i+1)%vs.length]
      edge(part.edges,a,b)
      edge(partFor(id).edges,b,a)
    }
    for(let i=1;i<vs.length-1;i++){
      const a=vs[0],b=vs[i],c=vs[i+1]
      if(a.p===b.p||a.p===c.p||b.p===c.p)continue
      if(source<0)part.cap.push(a,b,c)
      else for(const v of [a,b,c]){
        part.position.push(v.p.x,v.p.y,v.p.z)
        part.normal.push(v.nx,v.ny,v.nz)
        part.uv.push(v.u,v.v)
        part.face.push(source)
        part.point.push(v.p)
      }
    }
  })
  for(const {position,cap,edges} of parts.values())if(position.length)for(const v of seal(edges.values())){
    // 여러 절단면이 만나는 곳을 막으며 생긴 가운데 점에는 아직 번호가 없다.
    if(!v.p.id)v.p=point(v.p.x,v.p.y,v.p.z)
    cap.push(v)
  }
  give(slivers([...parts.values()],rig.height,manual))
  const result=[]
  for(const {id,position,normal,uv,face,cap} of parts.values()){
    if(!position.length)continue
    result.push({id,position:Float32Array.from(position),normal:Float32Array.from(normal),uv:Float32Array.from(uv),face,cap})
  }
  return result
}
