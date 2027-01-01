import test from 'node:test'
import assert from 'node:assert/strict'
import {bake} from '../dist/v2/artic/bake.js'
import {choose,hasten} from '../dist/v2/artic/gaze.js'
import {glide,grid,pairs} from '../dist/v2/artic/glide.js'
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
  const packed=pack(sheet()),v=[view(quarters)],{angles,board,cams,...rest}=bake(packed,v,{limit:512,angles:true})
  assert.deepEqual(rest,bake(packed,v,{limit:512}))
  assert.equal(angles.sight.length,packed.length/24)
  assert.deepEqual(angles.toward,[[0,0,1]])
  // 얼굴 칸은 사진의 좌표로 만든다. 그 좌표가 행렬과 같은 모음 자리를 가리켜야 한다.
  const [ku,kv,bu,bv]=board.places[0],m=angles.matrices[0],p=[.3,-.2,0],row=r=>m[r]*p[0]+m[r+4]*p[1]+m[r+8]*p[2]+m[r+12]
  assert.ok(Math.abs((.5+p[0]/2)*cams[0].width*ku+bu-row(0)/row(3))<1e-6)
  assert.ok(Math.abs((.5-p[1]/2)*cams[0].height*kv+bv-row(1)/row(3))<1e-6)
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
const ringed=(n=8)=>Array.from({length:n},(_,i)=>[Math.sin(i*2*Math.PI/n),0,Math.cos(i*2*Math.PI/n)])
test('한 바퀴를 도는 동안 사진의 비율이 끊기지 않고 이어진다',()=>{
  const toward=[...ringed(),[0,1,0]],way=pairs(toward)
  assert.equal(way.top,8)
  assert.equal(way.pairs.length,8)
  for(const trust of [0,.5,1]){
    const weights=a=>{
      const {a:first,b,mix}=choose(way,toward,[Math.sin(a),.1,Math.cos(a)],trust),w=Array(8).fill(0)
      w[first]+=1-mix;w[b]+=mix
      return w
    }
    assert.ok(weights(1e-6)[0]>.999&&weights(-1e-6)[0]>.999)
    let last=weights(0),sum=0
    for(let a=0;a<2*Math.PI;a+=.002){
      const w=weights(a)
      w.forEach((v,i)=>{assert.ok(Math.abs(v-last[i])<.06);sum+=Math.abs(v-last[i])})
      last=w
    }
    assert.ok(Math.abs(sum-16)<.1,'쌍마다 한 번씩만 바뀐다')
  }
})
test('맞는 무늬를 찾은 곳은 넓게, 못 찾은 곳은 짧게 섞고, 위에서는 윗면 사진으로 넘어간다',()=>{
  const toward=[...ringed(),[0,1,0]],way=pairs(toward),at=(t,trust)=>choose(way,toward,[Math.sin(t*Math.PI/4),0,Math.cos(t*Math.PI/4)],trust).mix
  assert.ok(at(.35,1)>.05&&at(.35,0)===0)
  assert.ok(Math.abs(at(.5,1)-.5)<1e-6&&Math.abs(at(.5,0)-.5)<1e-6)
  assert.equal(choose(way,toward,[0,.3,.95]).over,0)
  assert.equal(choose(way,toward,[0,.95,.3]).over,1)
})
test('돌리는 동안에는 무늬가 안 맞는 곳도 넓게 섞고, 멈추면 다시 또렷해진다',()=>{
  const toward=[...ringed(),[0,1,0]],way=pairs(toward),at=(t,haste)=>choose(way,toward,[Math.sin(t*Math.PI/4),0,Math.cos(t*Math.PI/4)],0,haste).mix
  // 4도씩 넘어가는 화면에서 사진 비율이 한 번에 바뀌는 양
  const most=haste=>Math.max(...Array.from({length:91},(_,i)=>Math.abs(at(i/100+4/45,haste)-at(i/100,haste))))
  assert.ok(most(0)>.7&&most(1)<.15)
  const spin=(value,speed,time,fps)=>{for(let i=0;i<time*fps;i++)value=hasten(value,speed,1/fps);return value}
  assert.equal(spin(0,.073,5,60),0,'격납고의 느린 흔들림에는 또렷하게 둔다')
  assert.ok(spin(0,1,.4,60)>.9&&spin(1,0,1,60)<.05)
  assert.ok(Math.abs(spin(0,1,.4,30)-spin(0,1,.4,60))<.01,'화면 속도와 무관하다')
})
test('쓰지 않는 사진은 건너뛰고 앞뒤 사진을 잇는다',()=>{
  const {pairs:list}=pairs(ringed(),ringed().map((_,i)=>i!==3)),link=list.map(p=>p.a+'-'+p.b)
  assert.ok(link.includes('2-4')&&!link.some(v=>/3/.test(v)))
  assert.ok(Math.abs(list.reduce((n,p)=>n+p.span,0)-2*Math.PI)<1e-6)
})

// 평판의 무늬가 뒤 사진에서 shift만큼 오른쪽에 찍힌 두 사진. 사진 모음에 좌우로 나란히 놓는다.
function slid(shift,paint){
  const n=24,points=[],index=[]
  for(let y=0;y<=n;y++)for(let x=0;x<=n;x++)points.push(2*x/n-1,2*y/n-1,0)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=y*(n+1)+x;index.push(a,a+1,a+n+1,a+n+1,a+1,a+n+2)}
  const width=1200,height=600,data=new Uint8ClampedArray(4*width*height).fill(96),inside=new Uint8Array(width*height)
  for(let l=0;l<2;l++)for(let y=50;y<550;y++)for(let x=50;x<550;x++){
    const k=y*width+l*600+x
    data.set(paint((x-300)/250-l*shift,(300-y)/250),4*k);inside[k]=1
  }
  const at=u=>[250/width,0,0,0, 0,-250/height,0,0, 0,0,0,0, u,.5,0,1]
  const q=Math.PI/9,toward=[[-Math.sin(q),0,Math.cos(q)],[Math.sin(q),0,Math.cos(q)]]
  const out=glide({index:Uint32Array.from(index),points:Float32Array.from(points)},new Uint16Array(index.length/3).fill(3),
    {data,inside,width,height,matrices:[at(.25),at(.75)]},{center:[0,0,0],toward})
  const p=out.pairs.findIndex(v=>v.a===0),mid=y=>x=>4*((p*grid+y)*out.width+x),cell=mid(grid/2)(grid/2)
  return {move:[...out.data.subarray(cell,cell+4)].map((v,i)=>v*(i&1?height:width)/250),trust:out.data[cell+4*grid],tone:[...out.data.subarray(cell+8*grid,cell+8*grid+3)],out,p}
}
const blocks=(x,y)=>{const h=Math.abs(Math.sin(Math.floor(x*9)*12.9+Math.floor(y*9)*78.2)*43758)%1;return [40+180*h,60+120*(1-h),90]}
test('어긋난 무늬를 찾아 두 사진을 반씩 서로를 향해 옮긴다',()=>{
  const {move:[ax,ay,bx,by],trust,out,p}=slid(.1,blocks)
  assert.ok(Math.abs(ax+.05)<.012&&Math.abs(bx-.05)<.012,ax+' '+bx)
  assert.ok(Math.abs(ay)<.012&&Math.abs(by)<.012)
  assert.ok(trust>.9)
  // 반대쪽으로 도는 320도는 사이가 너무 넓어 옮기지 않는다.
  const from=4*(1-p)*grid*out.width
  assert.ok(out.data.subarray(from,from+4*grid*out.width).every(v=>v===0))
})
test('무늬가 없거나 서로 다른 사진이면 옮기지 않고, 밝기 차이는 따로 적는다',()=>{
  const plain=slid(0,()=>[120,120,120])
  assert.ok(plain.move.every(v=>Math.abs(v)<.005))
  let side=0
  const other=slid(0,(x,y)=>{side++;const h=Math.abs(Math.sin(side*12.9)*43758)%1;return [255*h,255*(1-h),255*(h>.5)]})
  assert.ok(other.trust<.2&&other.move.every(v=>Math.abs(v)<.02))
  let count=0
  const {tone,trust}=slid(0,(x,y)=>blocks(x,y).map(v=>v+(count++<750000?0:30)))
  assert.ok(trust>.9&&tone.every(v=>v>.05),tone.join())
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
