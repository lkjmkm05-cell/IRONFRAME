import test from 'node:test'
import assert from 'node:assert/strict'
import {bake} from '../dist/v2/artic/bake.js'
import {choose} from '../dist/v2/artic/gaze.js'
import {jointMeshes} from '../dist/v2/artic/pieces.js'

// 8×8칸 평판. 앞면은 +z를 본다.
function sheet(z=0,n=8,x0=-.5,x1=.5){
  const out=[]
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=k=>x0+(x1-x0)*k/n,y=k=>-.5+k/n
    const a=[x(i),y(j),z],b=[x(i+1),y(j),z],c=[x(i),y(j+1),z],d=[x(i+1),y(j+1),z]
    for(const v of [a,b,c,c,b,d])out.push(...v)
  }
  return out
}
const pack=xyz=>{
  const p=new Float32Array(xyz.length/9*24)
  p.set(xyz)
  return p
}
const size=64
function view(paint,{from=1,mask=()=>1,confidence=1}={}){
  const w=2*size,data=new Uint8ClampedArray(4*w*w),m=new Uint8Array(size*size)
  for(let y=0;y<w;y++)for(let x=0;x<w;x++)data.set([...paint((x+.5)/w,(y+.5)/w),255],4*(y*w+x))
  for(let i=0;i<m.length;i++)m[i]=mask(i%size,i/size|0)?1:0
  return {width:size,height:size,mask:m,confidence,eye:[0,0,4*from],
    matrix:[from,0,0,0, 0,1,0,0, 0,0,-.25*from,-.25*from, 0,0,0,1],photo:{data,width:w,height:w,x:0,y:0,scale:2}}
}
// 셰이더와 같은 계산으로 기체의 한 점이 가리키는 색을 읽는다.
function look({angles:{matrices,data,width,height}},l,[x,y,z]){
  const m=matrices[l],row=r=>m[r]*x+m[r+4]*y+m[r+8]*z+m[r+12]
  const u=Math.floor(row(0)/row(3)*width),v=Math.floor(row(1)/row(3)*height)
  return [...data.subarray(4*(v*width+u),4*(v*width+u)+3)]
}
const quarters=(x,y)=>[x<.5?220:40,y<.5?200:30,90]

test('방향별 사진은 요청할 때만 만들고 구운 색은 그대로 둔다',()=>{
  const packed=pack(sheet()),v=[view(quarters)],{angles,...rest}=bake(packed,v,{limit:512,angles:true})
  assert.deepEqual(rest,bake(packed,v,{limit:512}))
  assert.equal(angles.sight.length,packed.length/24)
  assert.deepEqual(angles.toward,[[0,0,1]])
})
test('기체의 점은 사진 모음에서 자기 사진의 같은 자리를 읽는다',()=>{
  const out=bake(pack(sheet()),[view(quarters),view((x,y)=>[10,x<.5?90:240,20]),view(()=>[70,70,70],{from:-1})],{limit:512,angles:true})
  const near=(a,b)=>a.forEach((c,i)=>assert.ok(Math.abs(c-b[i])<8,a+' ≠ '+b))
  const gain=look(out,0,[-.3,.3,0])[0]/220
  for(const [p,c] of [[[-.3,.3,0],[220,200,90]],[[.3,.3,0],[40,200,90]],[[.3,-.3,0],[40,30,90]]])
    near(look(out,0,p).map(q=>q/gain),c)
  assert.ok(look(out,1,[.3,0,0])[1]>2*look(out,1,[-.3,0,0])[1])
  assert.ok(out.angles.width<=512&&out.angles.height<=512)
  assert.ok(out.angles.sight.every(b=>(b&3)===3&&!(b&4)),'뒤를 보는 사진은 쓰지 않는다')
})
test('넓게 가려진 면은 빼고, 보이는 면에 둘러싸인 몇 면은 함께 쓴다',()=>{
  const back=sheet(-.3,20),front=w=>sheet(.2,2,-w,w).map((v,i)=>i%3===1?2*w*v:v)
  const seen=w=>{
    const {angles}=bake(pack([...back,...front(w)]),[view(quarters)],{limit:512,angles:true})
    return angles.sight.subarray(0,800).reduce((s,b)=>s+(b&1),0)
  }
  assert.ok(seen(.3)<620)
  assert.ok(seen(.03)>780)
})
test('배경은 기체 색으로 덮고 믿지 않는 사진은 어느 면에도 쓰지 않는다',()=>{
  const paint=x=>x<.5?[0,255,0]:[180,40,40]
  const out=bake(pack(sheet()),[view(paint,{mask:x=>x>=32}),view(paint,{confidence:0})],{limit:512,angles:true})
  const [r,g]=look(out,0,[-.05,0,0])
  assert.ok(r>150&&g<60,'경계 밖 '+r+','+g)
  assert.ok(out.angles.sight.every(b=>!(b&2)))
})
test('사진이 바뀌는 순간에도 섞는 비율이 이어진다',()=>{
  const toward=Array.from({length:8},(_,i)=>[Math.sin(i*Math.PI/4),0,Math.cos(i*Math.PI/4)])
  const weights=a=>{
    const {first,second,mix}=choose(toward,[Math.sin(a),0,Math.cos(a)]),w=Array(8).fill(0)
    w[first]+=1-mix;w[second]+=mix
    return w
  }
  assert.equal(weights(0)[0],1)
  assert.equal(weights(.3)[0],1)
  let last=weights(0)
  for(let a=0;a<2*Math.PI;a+=.001){
    const w=weights(a)
    w.forEach((v,i)=>assert.ok(Math.abs(v-last[i])<.05))
    last=w
  }
})
test('관절에서 잘린 조각도 원래 면의 사진을 물려받는다',()=>{
  const pins={root:[0,0,0],chest:[0,0,0],head:[0,10,0]},cuts={}
  for(const s of ['L','R']){
    cuts[s]={end:6,legTop:-5}
    for(const k of ['arm','fore','hand','foot','shin'])pins[k+s]=[0,0,0]
  }
  const rig={keys:['root','chest'],pins,cuts,ground:-10,height:20,anatomy:{gaps:[[-15,15]],axis:0,headHalf:1}}
  // 허리 절단면을 가로지르는 두 삼각형
  const packed=pack([-1,-1,0,1,-1,0,0,1,0, 2,-1,0,4,-1,0,3,1,0]),labels=Uint8Array.of(0,0)
  const {pieces}=jointMeshes(packed,labels,rig,null,null,undefined,Uint16Array.of(5,256))
  assert.equal(pieces.length,2)
  for(const {mesh:{geometry:{attributes:{position:p,sight}}}} of pieces){
    assert.equal(sight.count,p.count)
    for(let i=0;i<p.count;i++)assert.equal(sight.getX(i),p.getX(i)<1.5?5:256)
  }
  const plain=jointMeshes(packed,labels,rig,null,null)
  assert.ok(plain.pieces.every(({mesh})=>!mesh.geometry.attributes.sight))
})
