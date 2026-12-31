import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../dist/t.js'
import {classify} from '../dist/v2/artic/fit.js'
import {cutParts} from '../dist/v2/artic/cut.js'
import {cuffHeight} from '../dist/v2/artic/anatomy.js'
import {body} from '../dist/v2/artic/body.js'
import {journal} from '../dist/v2/artic/edits.js'
import {jointMeshes} from '../dist/v2/artic/pieces.js'
import {disposeBody} from '../dist/v2/play/view.js'

const rig={keys:['root','chest'],pins:{root:[0,0,0],chest:[0,0,0],head:[0,10,0]},cuts:{},ground:-10,height:20,
  anatomy:{gaps:[[-15,15]],axis:0,headHalf:1}}
for(const s of ['L','R']){
  rig.cuts[s]={end:6,legTop:-5}
  for(const k of ['arm','fore','hand','foot','shin'])rig.pins[k+s]=[0,0,0]
}

function prism(points,steps=1,hole=false){
  const path=new T.Shape(points.map(([x,z])=>new T.Vector2(x,z)))
  if(hole)path.holes.push(new T.Path([[-1,-1],[1,-1],[1,1],[-1,1]].map(q=>new T.Vector2(...q))))
  const g=new T.ExtrudeGeometry(path,{depth:2,steps,bevelEnabled:false})
  const a=g.attributes.position.array
  const xyz=[]
  for(let i=0;i<a.length;i+=3)xyz.push(a[i],a[i+2]-1,-a[i+1])
  g.dispose()
  return xyz
}
const square=[[-2,-2],[-2,2],[2,2],[2,-2]]
function pack(xyz){
  const packed=new Float32Array(xyz.length/9*24)
  packed.set(xyz)
  for(let i=0;i<xyz.length;i+=3){
    const [x,y,z]=xyz.slice(i,i+3),f=Math.floor(i/9)
    packed.set([x+y,y-z,z+x],xyz.length+i)
    packed.set([10*f+x+y,z-y],2*xyz.length+i/3*2)
  }
  return packed
}
const V=(a,i)=>new T.Vector3().fromArray(a,i)
function area(p){
  let sum=0
  for(let i=0;i<p.length;i+=9)sum+=new T.Triangle(V(p,i),V(p,i+3),V(p,i+6)).getArea()
  return sum
}
function closed(part){
  const edges=new Map(),xyz=Array.from(part.position)
  for(const {p} of part.cap)xyz.push(p.x,p.y,p.z)
  for(let i=0;i<xyz.length;i+=9){
    const vs=[0,3,6].map(j=>xyz.slice(i+j,i+j+3).join())
    for(let j=0;j<3;j++){
      const a=vs[j],b=vs[(j+1)%3]
      assert.notEqual(a,b)
      const key=[a,b].sort().join('|')
      edges.set(key,(edges.get(key)||'')+(a<b?'+':'-'))
    }
  }
  for(const [key,signs] of edges)assert.match(signs,/^(\+-|-\+)$/,key)
}

for(const [name,xyz,expected] of [
  ['오목한 단면',prism([[0,0],[3,0],[3,1],[1,1],[1,3],[0,3]]),5],
  ['나란한 두 고리',prism(square).concat(prism(square.map(([x,y])=>[x+6,y]))),32],
  ['속이 빈 고리',prism(square,1,true),12],
  ['절단면 위의 꼭짓점',prism(square,2),16]
])test(name+'의 양면 폐쇄, 법선과 개별 UV 보존',()=>{
  const packed=pack(xyz),labels=classify(packed,rig),old=packed.slice()
  const parts=cutParts(packed,labels,rig)
  assert.deepEqual(packed,old)
  assert.equal(labels.length,xyz.length/9)
  assert.equal(parts.length,2)
  assert.ok(Math.abs(area(xyz)-parts.reduce((s,p)=>s+area(p.position),0))<1e-6)
  const rims=[]
  for(const part of parts){
    const {position:p,normal,uv,cap}=part
    closed(part)
    const rim=new Set()
    for(let i=0;i<p.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2],u=uv[2*i/3],v=uv[2*i/3+1]
      const f=Math.round((u-x-y)/10)
      assert.equal(u,10*f+x+y)
      assert.equal(v,z-y)
      assert.deepEqual([...normal.slice(i,i+3)],[x+y,y-z,z+x])
      const original=new T.Triangle(V(xyz,9*f),V(xyz,9*f+3),V(xyz,9*f+6))
      assert.ok(original.containsPoint(V(p,i)))
      if(!y)rim.add([x,z].join())
    }
    rims.push(rim)
    let total=0
    for(let i=0;i<cap.length;i+=3){
      const tri=new T.Triangle(...cap.slice(i,i+3).map(v=>new T.Vector3().copy(v.p)))
      assert.equal(tri.getNormal(new T.Vector3()).y,part.id==='root'?1:-1)
      total+=tri.getArea()
    }
    assert.equal(total,expected)
  }
  assert.deepEqual(rims[0],rims[1])
})

test('절단면과 겹친 바닥은 원래 물체 한쪽에만 남는다',()=>{
  const xyz=prism(square).map((x,i)=>i%3===1?x+1:x)
  const packed=pack(xyz)
  const parts=cutParts(packed,classify(packed,rig),rig)
  assert.equal(parts.length,1)
  assert.equal(parts[0].id,'chest')
  assert.equal(parts[0].cap.length,0)
  closed(parts[0])
})

test('정강이와 발의 둥근 접합부는 둘레 안에서 겹치고 닫혀 있다',()=>{
  const model=structuredClone(rig)
  model.keys=['shinR','footR']
  model.pins.chest[1]=6
  model.cuts.R.legTop=4
  model.pins.shinR[1]=2
  const packed=pack(prism(square.map(([x,y])=>[x-4,y])))
  const parts=cutParts(packed,classify(packed,model),model)
  assert.equal(parts.length,2)
  parts.forEach(closed)
  const raised=parts[1].cap.filter(v=>v.p.y>0)
  assert.ok(raised.length)
  for(const {p} of raised)assert.ok(Math.abs(p.x+4)<2&&Math.abs(p.z)<2&&p.y<2)
})

test('원본 삼각형의 모든 조각에 붓 적용, 되돌리기',()=>{
  const packed=pack(prism(square)),labels=classify(packed,rig)
  const before=cutParts(packed,labels,rig)
  const edit=journal(rig.pins),id=labels.findIndex((_,i)=>{
    const y=[1,4,7].map(j=>packed[9*i+j])
    return Math.min(...y)<0&&Math.max(...y)>0
  })
  const dest=1-labels[id]
  edit.paint([id],dest,labels)
  const changed=labels.slice()
  for(const [f,k] of edit.overrides)changed[f]=k
  const after=cutParts(packed,changed,rig,edit.overrides)
  const belongs=(u,i)=>i%2===0&&Math.round(u/10)===id
  assert.ok(after[dest].uv.some(belongs))
  assert.ok(!after[1-dest].uv.some(belongs))
  assert.ok(edit.undo())
  assert.deepEqual(cutParts(packed,labels,rig,edit.overrides),before)
})

test('발목의 국소 최소, 신발 위 안정 구간과 일정한 폭의 기본값',()=>{
  const cuff=xs=>cuffHeight(xs.map((size,y)=>({size,y})),1)
  assert.equal(cuff([10,10,10,8,6,6,6,8,9,10,10,10]),5)
  assert.equal(cuff([10,10,10,9,8,7,7,7,7,7,7,7]),6)
  assert.equal(cuff(Array(18).fill(10)),1)
})

test('날개와 치마가 없어도 검토와 전투의 조각이 같고 교체 시 해제',()=>{
  const packed=pack(prism(square)),labels=classify(packed,rig)
  const scene=new T.Scene(),actor=body(scene,packed,rig,null)
  actor.rebuild(labels)
  const old=scene.children.filter(o=>o!==actor.bind)
  const paint=new T.MeshBasicMaterial(),{pieces,extras}=jointMeshes(packed,labels,rig,null,paint)
  const group=new T.Group()
  let freed=0
  for(const [i,{mesh}] of pieces.concat(extras).entries()){
    group.add(mesh)
    assert.deepEqual(mesh.geometry.attributes.position.array,old[i].geometry.attributes.position.array)
    for(const o of [mesh,old[i]])o.geometry.addEventListener('dispose',()=>freed++)
  }
  actor.rebuild(labels)
  assert.equal(freed,old.length)
  assert.ok(old.every(m=>!m.parent))
  disposeBody(group)
  assert.equal(freed,2*old.length)
  actor.dispose()
  assert.equal(scene.children.length,0)
})

test('다리 높이까지 늘어진 허리 장갑은 자르지 않고 허리에 남긴다',()=>{
  const model=structuredClone(rig)
  model.keys=['root','thighR','shinR','footR']
  model.pins.chest[1]=8
  model.cuts.R.legTop=4
  model.pins.shinR[1]=2
  const column=(x0,x1,y0,y1)=>prism([[x0,-1],[x0,1],[x1,1],[x1,-1]]).map((v,i)=>i%3===1?(y0+y1)/2+v*(y1-y0)/2:v)
  const leg=column(-6,-2,-1,6),plate=column(-1.5,-.5,3,6)
  const build=xyz=>{
    const packed=pack(xyz),labels=classify(packed,model)
    return {labels,parts:cutParts(packed,labels,model)}
  }
  const lowest=(part,test)=>{
    let y=Infinity
    for(let i=0;i<part.position.length;i+=3)if(test(part.position[i]))y=Math.min(y,part.position[i+1])
    return y
  }
  const {labels,parts}=build([...leg,...plate]),on=x=>x>-1.8
  parts.forEach(closed)
  assert.deepEqual(parts.map(p=>p.id).sort(),['footR','root','shinR','thighR'])
  assert.ok([...labels.slice(leg.length/9)].every(k=>k===0))
  assert.equal(lowest(parts.find(p=>p.id==='root'),on),3)
  for(const part of parts)if(part.id!=='root'){
    assert.equal(lowest(part,on),Infinity)
    assert.ok(part.cap.every(v=>!on(v.p.x)))
  }
  // 발까지 이어진 다리를 찾지 못하면 허벅지를 떼지 않는다.
  const short=build(column(-6,-2,3,6))
  assert.ok(short.parts.some(p=>p.id==='thighR'))
})
