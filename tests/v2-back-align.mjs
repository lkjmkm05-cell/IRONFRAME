import test from 'node:test'
import assert from 'node:assert/strict'
import {align,cameras,surface,gaze,upper} from '../dist/v2/back/align.js'
import {same} from '../dist/v2/back/build.js'
import {lens,look,proj,exp,mul,app,rng} from '../dist/v2/back/math.js'
import {bake} from '../dist/v2/artic/bake.js'

const near=(a,b,e=1e-3)=>assert.ok(Math.abs(a-b)<e,a+' / '+b)
const width=300,height=400
// 로봇 뒤(-z)의 눈에서 가운데를 보는 카메라. 몸 사진과 같은 꼴의 행렬이다.
function shoot(eye,f,w,h){
  const u=v=>{const l=Math.hypot(...v);return v.map(t=>t/l)},x3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
  const z=u(eye.map(v=>-v)),x=u(x3(z,[0,1,0])),y=x3(z,x),R=[...x,...y,...z],t=app(R,eye).map(v=>-v),a=2*f/w,b=-2*f/h,m=[]
  for(let i=0;i<3;i++)m.push(a*R[i],b*R[3+i],0,R[6+i])
  return [...m,a*t[0],b*t[1],0,t[2]]
}
const see=(m,[x,y,z],w,h)=>{const d=m[3]*x+m[7]*y+m[11]*z+m[15];return [w*(.5+.5*(m[0]*x+m[4]*y+m[8]*z+m[12])/d),h*(.5-.5*(m[1]*x+m[5]*y+m[9]*z+m[13])/d)]}
// 울퉁불퉁한 등판 위의 점을 뒤쪽 카메라 네 대와 몸 사진 세 장에서 본다.
function scene(wrong=0){
  lens({width:1500,height:2000,focal:2600})
  const next=rng(3),C=[0,1,2,3].map(i=>({...look(i),f:2600})),p=[.02,3.1,-.1,.03,.2,-.05,-.6]
  const R=exp(p.slice(0,3)),s=Math.exp(p[6]),body=X=>app(R,X).map((v,k)=>s*v+p[3+k])
  const deep=(x,y)=>.06*Math.sin(9*x)+.05*Math.cos(11*y),grid=[],n=40
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const at=(a,b)=>{const x=.9*(a/n-.5),y=.9*(b/n-.5);return body([x,y,deep(x,y)])},[a,b,c,d]=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)]
    grid.push(...a,...b,...c,...a,...c,...d)
  }
  const pos=Float32Array.from(grid),eyes={4:[1,.3,-1.2],5:[0,.3,-1.6],6:[-1,.3,-1.2]}
  const shots=Object.fromEntries(Object.entries(eyes).map(([k,eye])=>{const matrix=shoot(eye,700,2*width,2*height);return [k,{matrix,at:surface(pos,matrix,width,height)}]}))
  const links=[[0,1],[0,2],[0,3],[2,3]].map(([a,b])=>({a,b,m:[]})),pairs=[]
  for(let t=0;t<160;t++){
    const x=.7*(next()-.5),y=.7*(next()-.5),X=[x,y,deep(x,y)],q=C.map(c=>proj(c,X))
    for(const l of links)l.m.push([q[l.a][0],q[l.a][1],q[l.b][0],q[l.b][1],.5])
    const slot=4+t%3,i=t%4,bad=next()<wrong,[u,v]=see(shots[slot].matrix,bad?body([.7*(next()-.5),.7*(next()-.5),0]):body(X),2*width,2*height)
    pairs.push([i,slot,q[i][0],q[i][1],u,v,.6])
  }
  return {C,p,body,input:{C,links,pairs,shots,width,height}}
}
test('무늬 짝의 절반이 틀려도 뒤쪽 사진이 찍힌 자리와 크기를 찾는다',()=>{
  const {C,p,body,input}=scene(.5),fit=align(input)
  near(fit.p[6],p[6],.01);assert.ok(same(fit));assert.equal(fit.photos,4)
  // 바꾼 카메라로 봐도 같은 점이 사진의 같은 자리에 찍힌다.
  cameras(C,fit.p).forEach(({matrix,eye},i)=>{
    const X=[.1,-.1,.05],a=proj(C[i],X),b=see(matrix,body(X),1500,2000)
    near(a[0],b[0],4);near(a[1],b[1],4)
    assert.ok(eye[2]<0&&eye[1]>.2)
  })
})
test('무늬가 모두 어긋나면 다른 로봇으로 본다',()=>{
  const fit=align(scene(1).input)
  assert.ok(!same(fit),fit.good)
  assert.ok(!same(align({...scene(0).input,pairs:[]})))
})
test('몸 사진의 방향을 뒤쪽 사진의 좌표로 읽는다',()=>{
  // 바로 뒤 위에서 본 몸 사진은 안내의 바로 뒤 사진과 같은 쪽을 본다.
  const R=gaze(shoot([0,1,-1.28],700,600,800)),L=look(0).R
  R.forEach((v,k)=>near(v,L[k],.02))
})
test('몸 사진은 기체의 위쪽만 잘라 키운다',()=>{
  const mask=new Uint8Array(60*80),rgb=new Uint8Array(3*120*160).fill(90)
  for(let y=20;y<60;y++)for(let x=20;x<40;x++)mask[y*60+x]=1
  const {w,h,x0,y0,g}=upper({rgb,mask},60,80)
  assert.deepEqual([x0,y0],[20,20]);assert.ok(w>1.7*78&&h<1.8*100);near(g[5*w+5],90,.01)
  assert.equal(upper({rgb,mask:new Uint8Array(4800)},60,80),null)
})
test('더 찍은 사진은 보이지 않던 면에 색을 보태고 방향별 사진에는 들지 않는다',()=>{
  // 위를 보는 판과 앞을 보는 판. 앞 사진에는 위판이 거의 눕혀 찍힌다.
  const tri=(...v)=>v.flat(),pos=[...tri([-1,0,0],[1,0,0],[1,1,0]),...tri([-1,0,0],[1,1,0],[-1,1,0]),...tri([-1,1,0],[1,1,0],[1,1,-1]),...tri([-1,1,0],[1,1,-1],[-1,1,-1])]
  const packed=new Float32Array(24*4);packed.set(pos)
  const view=(eye,colour,more)=>{const w=80,h=80,data=new Uint8ClampedArray(4*w*h);for(let i=0;i<w*h;i++)data.set([...colour,255],4*i);return {eye,matrix:shoot(eye,60,w,h),mask:new Uint8Array(w*h).fill(1),width:w,height:h,photo:{data,width:w,height:h,x:0,y:0,scale:1},...more}}
  const front=view([0,1.6,5],[200,60,60],{front:true}),back=view([0,5,-.6],[60,60,200],{extra:true}),own=new Uint8Array(4).fill(1)
  const tint=(out,f)=>{const o=2*3*f+18*4,u=[0,1].map(k=>(out.packed[o+k]+out.packed[o+2+k]+out.packed[o+4+k])/3),i=4*((u[1]*out.height|0)*out.width+(u[0]*out.width|0));return [...out.data.subarray(i,i+3)]}
  const plain=bake(packed,[front],{angles:true}),more=bake(packed,[front,back],{angles:true,own})
  const a=tint(plain,2),b=tint(more,2),c=tint(more,0)
  assert.ok(a[0]>a[2]&&b[2]>b[0]&&c[0]>c[2],[a,b,c].join(' / '))
  assert.equal(more.cams.length,1);assert.equal(more.angles.matrices.length,1)
  // 앞 사진에 눕혀 찍힌 위판은 방향별 사진 대신 구운 색을 쓴다.
  assert.equal(more.angles.sight[2],0);assert.equal(more.angles.sight[0],1);assert.equal(plain.angles.sight[2],1)
})
