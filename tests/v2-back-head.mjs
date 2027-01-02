import test from 'node:test'
import assert from 'node:assert/strict'
import {outlines} from '../dist/v2/back/outline.js'
import {split,sixteen} from '../dist/v2/back/split.js'
import {sort,fade} from '../dist/v2/back/turn.js'
import {settle,canon,centre,pack,fits} from '../dist/v2/back/build.js'
import {scope,W,N} from '../dist/v2/back/depth.js'
import {visible,put} from '../dist/v2/back/place.js'
import {carve,rejoin} from '../dist/v2/back/trim.js'
import {horns,slim} from '../dist/v2/back/horns.js'
import {repaint} from '../dist/v2/back/repaint.js'
import {crew} from '../dist/v2/back/pool.js'
import {room} from '../dist/v2/back/run.js'
import {crown,far} from '../dist/v2/back/crown.js'
import {placeRear,rearOverall,rearInput} from '../dist/v2/auto/session.js'

const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e,a+' / '+b)

test('네 장을 한 번에 고르면 이름 순서로 채우고, 모자라면 빈칸부터 채운다',()=>{
  const f=name=>({name}),empty=[null,null,null,null]
  assert.deepEqual(placeRear(empty,[f('10'),f('2'),f('1'),f('3')]).map(v=>v.name),['1','2','3','10'])
  assert.deepEqual(placeRear([f('a'),null,null,null],[f('c'),f('b')]).map(v=>v?.name),['a','b','c',undefined])
  assert.deepEqual(placeRear([f('a'),f('b'),f('c'),f('d')],[f('x')],2).map(v=>v.name),['a','b','x','d'])
})
test('뒷머리 진행률은 되돌아가지 않는다',()=>{
  let v=0
  for(const s of ['배경','자리','깊이','맞춤','목 둘레','다듬기'])for(const f of [0,.5,1]){const n=rearOverall(v,s,f);assert.ok(n>=v);v=n}
  near(v,1)
  // 한 번 더 재는 바람에 앞 단계가 다시 와도 그대로다.
  assert.equal(rearOverall(.5,'깊이',.1),.5)
})
test('윗면 사진은 뒷머리 계산에 넘기지 않는다',()=>{
  const scores=[1,5,9].map(slot=>({slot,matrix:[slot],eye:[0,0,0],mm:slot===1?0:26})),photos=scores.map(s=>({file:'f'+s.slot,mask:[],width:2,height:3}))
  const {views,mm}=rearInput({packed:0,labels:0,rig:0},{summary:{scores},photos},[])
  assert.deepEqual(views.map(v=>[v.slot,v.file]),[[1,'f1'],[5,'f5']])
  assert.equal(mm,26)
})

// 가운데 기둥만 기체로 찾은 사진. 양옆에 같은 색 날개가 이어져 있다.
function picture(wing,ground){
  const w=120,h=160,rgba=new Uint8ClampedArray(4*w*h),mask=new Uint8Array(w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const q=y*w+x,core=x>45&&x<75&&y>50,side=y>90&&y<130
    rgba.set([...(core||side?wing:ground),255],4*q)
    mask[q]=core?1:0
  }
  return {image:{rgba,width:w,height:h},mask,at:(m,x,y)=>m[y*w+x]}
}
test('배경으로 지워진 같은 색의 날개를 되돌린다',()=>{
  const {image,mask,at}=picture([30,120,50],[170,120,70]),four=Array(4),[out]=outlines(four.fill(image),four.slice().fill(mask),Uint8Array.from({length:300},(_,i)=>[30,120,50][i%3]))
  assert.equal(at(out,10,110),1);assert.equal(at(out,110,110),1)
  assert.equal(at(out,10,20),0);assert.equal(at(out,60,20),0)
})
test('배경이 기체와 같은 색이어도 배경을 기체로 잡지 않는다',()=>{
  const {image,mask,at}=picture([200,200,200],[200,200,200]),four=Array(4),[out]=outlines(four.fill(image),four.slice().fill(mask),new Uint8Array(300).fill(200))
  assert.equal(at(out,60,110),1);assert.equal(at(out,10,20),0);assert.equal(at(out,110,110),0)
})

const faces=(n,seed=3)=>{let s=seed;const r=()=>(s=s*16807%2147483647)/2147483647-.5,a=new Float32Array(24*n);for(let f=0;f<n;f++){const c=[r(),r(),r()];for(let i=0;i<9;i++){a[9*f+i]=c[i%3]+.05*r();a[9*n+9*f+i]=r()}for(let i=0;i<6;i++)a[18*n+6*f+i]=r()}return a}
const area=(p,n)=>{let s=0;for(let f=0;f<n;f++){const a=[0,1,2].map(k=>p[9*f+3+k]-p[9*f+k]),b=[0,1,2].map(k=>p[9*f+6+k]-p[9*f+k]);s+=Math.hypot(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])/2}return s}
test('감출 면을 나눠도 빈틈이나 겹침 없이 몸 전체가 남는다',()=>{
  const n=60,packed=faces(n),labels=Uint8Array.from({length:n},(_,i)=>i%5),at=[0,0,0],r=.35,inside=split(packed.subarray(0,9*n),{at,r})
  let size=0,k=0;for(const v of inside){size+=v?16:1;k+=v}
  assert.ok(k>3&&k<n)
  const hide=Uint8Array.from({length:size},(_,i)=>i%7?0:1+i%2),parts=sort({packed,labels,sight:new Uint32Array(n).fill(5)},{hide,at,r})
  near(parts.reduce((s,p)=>s+area(p.packed,p.labels.length),0),area(packed,n))
  for(const p of parts){assert.equal(p.packed.length,24*p.labels.length);assert.equal(p.sight.length,p.labels.length);assert.ok(p.sight instanceof Uint32Array)}
  // 감출 것이 없으면 원래 면 그대로다.
  const [all]=sort({packed,labels},{hide:new Uint8Array(size),at,r})
  assert.deepEqual(all.packed,packed);assert.deepEqual(all.labels,labels)
  assert.throws(()=>sort({packed,labels},{hide:hide.subarray(1),at,r}))
})
test('열여섯 조각은 한 면을 정확히 채운다',()=>{
  assert.equal(sixteen.length,16)
  near(sixteen.reduce((s,[a,b,c])=>s+Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])),0),1)
})
test('앞에서는 옛 얼굴만, 뒤에서는 새 머리만 보이고 그 사이에 비는 각도가 없다',()=>{
  for(const above of [0,20,43,70]){
    assert.deepEqual(fade(0,above),{head:[1,0],body:[1,0]})
    assert.deepEqual(fade(180,above),{head:[0,1],body:[0,1]})
    for(let a=0;a<180;a++)for(const [old,fresh] of Object.values(fade(a,above)))assert.ok(Math.max(old,fresh)>.999)
  }
})

test('몸을 기준 크기로 옮겼다가 그대로 되돌린다',()=>{
  const packed=Float32Array.from({length:18},(_,i)=>i/10),rig={height:2,pins:{head:[.1,1.6,0]}},frame=canon(packed,2,rig)
  frame.undo(frame.pos).forEach((v,i)=>near(v,packed[i]))
  frame.point(rig.pins.head).forEach((v,k)=>near(v,[-.0056341,.2385477,.0032698][k]))
  // 카메라 행렬도 함께 옮겨 같은 점이 사진의 같은 자리에 찍힌다.
  const m=[.9,.1,0,0,-.1,.9,.2,0,.3,0,1,1,.5,.6,3,4],to=(m,[x,y,z])=>[0,1,2,3].map(i=>m[i]*x+m[4+i]*y+m[8+i]*z+m[12+i]),p=[.3,.4,.5]
  const a=to(m,p),b=to(frame.matrix(m),frame.point(p))
  near(a[0]/a[3],b[0]/b[3]);near(a[1]/a[3],b[1]/b[3])
})
test('찍은 거리가 달라도 머리는 같은 크기와 자리에서 시작한다',()=>{
  const view=(at,far,turn)=>{const z=[Math.sin(turn),0,Math.cos(turn)];return {R:[z[2],0,-z[0],0,1,0,...z],c:at.map((v,k)=>v-far*z[k])}}
  for(const far of [.5,1,3]){
    const at=[.2,-.1,.4],{scale,from}=settle({C:[-.5,0,.5,1].map(t=>view(at,far,t))})
    near(scale*far,1.3222);near(from[0],at[0]-.009);near(from[2],at[2]+.021)
  }
})
test('몸 사진과 이어지지 않는 머리는 쓰지 않는다',()=>{
  // 실제 사진으로 잰 값이다. 같은 로봇 두 번과 다른 로봇 두 대.
  assert.ok(fits({points:187.9,good:84,cover:.656,spread:.24}))
  assert.ok(fits({points:184.6,good:111,cover:.457,spread:.26}))
  assert.ok(!fits({points:118,good:28,cover:.435,spread:.33}))
  assert.ok(!fits({points:95.1,good:36,cover:.099,spread:.15}))
  // 등에 판이 선 로봇. 바로 맞춘 것과, 다른 로봇의 머리를 댄 것.
  assert.ok(fits({points:165.2,good:85,cover:.51,spread:.13}))
  assert.ok(!fits({points:119.9,good:31,cover:.655,spread:.43}))
  assert.ok(!fits({points:126.1,good:49,cover:.316,spread:.26}))
})
test('머리를 가리는 등판까지의 거리를 따로 잰다',()=>{
  // 카메라는 z=2에서 뒤를 본다. 머리는 z=0, 그 앞의 등판은 왼쪽 절반만 가린다.
  const face=(x0,x1,z)=>[x0,-1,z,x1,-1,z,x1,1,z,x0,-1,z,x1,1,z,x0,1,z],m=[1,0,0,0,0,1,0,0,0,0,1,-1,0,0,0,2]
  const {own,deep}=visible(Float32Array.from([...face(-1,1,0),...face(-1,0,.5)]),[0,0,1,1],['head','pack'],m,20,20),at=x=>10*20+x
  assert.equal(own[at(13)],1);assert.equal(own[at(7)],3)
  near(deep[at(7)],1.5,.01);assert.ok(deep[at(13)]>1e8)
})
test('머리가 작거나 커도 다듬을 때는 같은 크기와 자리로 옮긴다',()=>{
  scope('head')
  const packed=Float32Array.from({length:18},(_,i)=>i/10),rig={height:2,pins:{head:[.1,1.6,0]}},frame=canon(packed,2,rig)
  for(const size of [-1.4,-1]){
    const p=[.1,3,-.2,.01,.31,-.05,size],own=centre(packed,2,frame,p)
    near(own.p[6],Math.log(.3515))
    // 머리와 몸이 함께 옮겨진다.
    const a=frame.undo(Float32Array.from(put(p,[.1,.2,.1]))),b=own.frame.undo(Float32Array.from(put(own.p,[.1,.2,.1])))
    a.forEach((v,k)=>near(v,b[k],1e-4))
  }
})
test('새 머리를 목에서 머리와 가슴으로 나누고 안 보일 면의 무리를 적는다',()=>{
  const tri=(x,y,z)=>[x,y,z,x+.001,y,z,x,y+.001,z],frame={undo:X=>X}
  const X=Float32Array.from([...tri(0,.3,0),...tri(0,.2,0)]),C=new Uint8Array(24).fill(9),J=Uint32Array.from([0,1,2,3,4,5])
  const P=Float32Array.from([...tri(0,.3,0),...tri(.2,.3,0),...tri(0,.1,0)]),out=pack({X,J,C,gone:[1,1,0]},P,frame)
  assert.deepEqual([...out.head],[0,1,2]);assert.deepEqual([...out.chest],[3,4,5]);assert.deepEqual([...out.hide],[1,2,0]);assert.equal(out.colour.length,18)
  // 아래 테두리가 낮은 머리는 낮은 곳에서 나눈다.
  assert.deepEqual([...pack({X,J,C,gone:[1,1,0],low:.19},P,frame).head],[0,1,2,3,4,5])
})

test('사진의 배경 앞에 놓인 새 면만 깎고 경계에 걸친 면은 남긴다',()=>{
  const X=Float32Array.from([0,0,0,1,0,0,0,1,0,5,0,0,5,1,0]),made={X,J:Uint32Array.from([0,1,2,1,2,3,2,3,4]),keep:7},out=carve(made,p=>p[0]>3)
  assert.deepEqual([...out.J],[0,1,2,1,2,3]);assert.equal(out.keep,7);assert.equal(made.J.length,9)
})
test('등판의 옛 면은 사진에 찍힌 큰 덩어리만 되살린다',()=>{
  // 한 변이 .01인 네모 칸을 이어 붙인 판 세 장: 찍힌 큰 판, 찍힌 작은 조각, 찍히지 않은 큰 판
  const P=[],own=[],sheet=(n,at,who)=>{for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=at+x*.01,b=y*.01,c=a+.01,d=b+.01;P.push(a,b,0,c,b,0,c,d,0,a,b,0,c,d,0,a,d,0);own.push(who,who)}}
  sheet(10,-.3,'big');sheet(3,0,'small');sheet(10,.2,'unseen')
  const n=own.length,gone=new Uint8Array(n).fill(1),still=new Uint8Array(n)
  gone[0]=0
  // 큰 판에서 몇 면이 안 찍혔어도 둘레를 따라 함께 되살아난다.
  rejoin(Float32Array.from(P),gone,still,f=>own[f]!=='unseen'&&![51,90,128].includes(f))
  own.forEach((who,f)=>assert.equal(still[f],who==='big'?0:1,who+f))
})
// 머리통과 비스듬한 뿔 하나를 뒤쪽 네 자리에서 찍은 사진
const stage=({horn=true}={})=>{
  const w=640,h=640,root=[.03,.345,.02],tip=[.075,.395,-.02],aim=[0,.34,.01],balls=[[[0,.32,.02],.045]]
  if(horn)for(let i=0;i<=60;i++)balls.push([root.map((v,k)=>v+(tip[k]-v)*i/60),.004])
  const cams=[[180,36],[145,36],[215,36],[180,62]].map(([a,e])=>{a*=Math.PI/180;e*=Math.PI/180
    const f=[-Math.sin(a)*Math.cos(e),-Math.sin(e),-Math.cos(a)*Math.cos(e)],r=[f[2]/Math.hypot(f[0],f[2]),0,-f[0]/Math.hypot(f[0],f[2])].map(v=>-v),d=[f[1]*r[2]-f[2]*r[1],f[2]*r[0]-f[0]*r[2],f[0]*r[1]-f[1]*r[0]]
    return {R:[...r,...d,...f],c:aim.map((v,k)=>v-f[k]),f:2*1500,cx:w,cy:h,x0:0,y0:0,s:1}})
  const masks=[],photos=[]
  for(const c of cams){const m=new Uint8Array(w*h),p=new Uint8Array(12*w*h).fill(90)
    for(const [q,r] of balls){const v=q.map((t,k)=>t-c.c[k]),[x,y,z]=[0,1,2].map(i=>c.R[3*i]*v[0]+c.R[3*i+1]*v[1]+c.R[3*i+2]*v[2]),X=w/2+1500*x/z,Y=h/2+1500*y/z,S=1500*r/z
      for(let b=Math.floor(Y-S);b<=Y+S;b++)for(let a=Math.floor(X-S);a<=X+S;a++)if((a-X)**2+(b-Y)**2<=S*S)m[b*w+a]=1}
    for(let y=0;y<2*h;y++)for(let x=0;x<2*w;x++)if(m[(y>>1)*w+(x>>1)])p.set([200,40,40],3*(y*2*w+x))
    masks.push(m);photos.push(p)}
  // 부서진 옛 뿔: 뿔 둘레의 면 하나와 몸의 면 하나, 그리고 남아야 할 머리통의 면 하나
  const mid=root.map((v,k)=>(v+tip[k])/2),tri=c=>[...c,c[0]+.001,c[1],c[2],c[0],c[1]+.001,c[2]]
  const made={X:Float32Array.from([...tri(mid),...tri([0,.33,-.02])]),J:Uint32Array.from([0,1,2,3,4,5]),C:new Uint8Array(24).fill(255),gone:new Uint8Array(2)}
  return {made,root,tip,ask:{cams,inv:X=>X,eyes:cams.map(c=>c.c),masks,photos,width:2*w,height:2*h,gain:[1,1,1],pos:Float32Array.from([...tri(mid),...tri([0,.33,-.02])]),mine:()=>true}}
}
test('붓이 들어가지 않는 가는 부분만 고른다',()=>{
  const on=Uint8Array.from({length:60*40},(_,q)=>{const x=q%60,y=q/60|0;return x>4&&x<35&&y>4&&y<35||x>=35&&x<55&&y>17&&y<22?1:0}),t=slim(on,60,40,6)
  assert.equal(t[20*60+50],1);assert.equal(t[20*60+20],0);assert.equal(t[2*60+50],0)
})
test('가는 뿔은 네 사진의 윤곽을 따라 새로 서고 부서진 옛 뿔은 빠진다',()=>{
  const {made,root,tip,ask}=stage(),out=horns(made,ask)
  assert.equal(out.horns,1);assert.deepEqual([...out.gone],[1,0]);assert.deepEqual([...out.J.slice(0,3)],[3,4,5])
  const d=tip.map((v,k)=>v-root[k]),l=Math.hypot(...d)
  let end=0
  for(let i=6;i<out.X.length/3;i++){const p=[0,1,2].map(k=>out.X[3*i+k]-root[k]),t=p.reduce((a,v,k)=>a+v*d[k],0)/l,off=Math.hypot(...p.map((v,k)=>v-t*d[k]/l))
    end=Math.max(end,t);// 윤곽만으로는 양 끝의 깊이가 덜 정확하다
    assert.ok(off<(t>.028&&t<.07?.006:.0105),'뿔에서 벗어난 거리 '+off);if(t>.02)assert.ok(out.C[4*i]>190&&out.C[4*i+1]<50)}
  assert.ok(Math.abs(end-l-.004)<.006,'뿔의 길이 '+end+' / '+l)
})
test('뿔이 없는 머리는 그대로 둔다',()=>{const {made,ask}=stage({horn:false});assert.equal(horns(made,ask),made)})
test('다시 칠할 때 가려진 점과 아주 다른 색은 받지 않는다',()=>{
  // 카메라는 +z에서 내려다본다. 오른쪽 절반은 앞의 것에 가려 있다.
  const X=[],J=[],n=9;for(let y=0;y<n;y++)for(let x=0;x<n;x++)X.push(x,y,0)
  for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++){const a=y*n+x;J.push(a,a+1,a+n+1,a,a+n+1,a+n)}
  const C=new Uint8Array(4*n*n).fill(200),depth=new Float32Array(n*n).map((_,q)=>q%n>5?4:10),view={eye:[4,4,10],at:p=>[p[0],p[1],10-p[2]],depth,w:n,h:n,scale:1,edge:1,pick:()=>[0,0,200]}
  const made={X:Float32Array.from(X),J:Uint32Array.from(J),C},blue=repaint(made,[view],()=>true),same=repaint(made,[view],()=>false)
  assert.deepEqual([...blue.slice(4*(4*n+2),4*(4*n+2)+3)],[0,0,200])
  assert.deepEqual([...blue.slice(4*(4*n+7),4*(4*n+7)+3)],[0,0,200],'가려진 점은 둘레의 색을 잇는다')
  assert.deepEqual([...same],[...C]);assert.equal(C[0],200)
})
test('일을 나눠 맡기고 순서대로 돌려받으며 한 번에 정한 수만 돌린다',async()=>{
  let busy=0,peak=0
  const port=()=>{const p={postMessage({share,job}){if(share)return queueMicrotask(()=>p.onmessage({data:{result:true}}));peak=Math.max(peak,++busy);setTimeout(()=>{busy--;p.onmessage({data:job===7?{error:'안 됨'}:{result:job*2}})},2)}};return p}
  const team=crew(Array.from({length:5},port))
  await team.share('a',1)
  assert.deepEqual(await team.run('x',[1,2,3,4,5,6],{most:2}),[2,4,6,8,10,12]);assert.equal(peak,2)
  await assert.rejects(team.run('x',[7]),/안 됨/)
})
test('휴대폰에서는 메모리를 많이 쓰는 일을 한 번에 하나만 한다',()=>{
  assert.deepEqual(room({cores:8,small:true}),{size:4,most:1})
  assert.deepEqual(room({cores:16,small:false}),{size:8,most:3})
  assert.deepEqual(room({cores:2,small:false}),{size:1,most:1})
})
// 둥근 머리가 어깨 앞에 놓인 사진. 깊이가 번져 어깨 일부도 머리인 줄 안다
const bust=body=>{
  const at=q=>[q%W,q/W|0],head=q=>{const [x,y]=at(q);return Math.hypot(x-280,y-240)<90},robot=new Uint8Array(N),core=new Uint8Array(N)
  for(let q=0;q<N;q++){const [x,y]=at(q);robot[q]=head(q)||y>250&&x>90&&x<470?1:0;core[q]=Math.hypot(x-280,y-240)<60||Math.hypot(x-200,y-300)<14?1:0}
  // 머리 가운데의 홈은 어둡고, 아래쪽은 그늘졌다
  const colour=(x,y)=>{const q=y*W+x;if(!robot[q])return [90,70,60];if(!head(q))return body;const k=x===280?.7:y>290?.6:1;return [220*k,220*k,225*k]}
  return {head,out:crown(colour,robot,core)}
}
test('깊이가 어깨로 번져도 색으로 머리만 가려낸다',()=>{
  const {head,out}=bust([20,60,200])
  let wrong=0,size=0;for(let q=0;q<N;q++){size+=head(q);wrong+=out[q]!==+head(q)}
  assert.ok(wrong<.05*size,'틀린 칸 '+wrong+' / '+size)
  assert.equal(out[300*W+200],0,'머리로 잘못 안 어깨');assert.equal(out[310*W+280],1,'그늘진 턱')
})
test('머리와 어깨의 색이 같으면 머리를 가려내지 않는다',()=>assert.equal(bust([220,220,225]).out,null))
test('가장 가까운 씨앗까지의 거리를 잰다',()=>{
  const on=new Uint8Array(20*10);on[5*20+4]=1
  const D=far(on,20);near(D[5*20+4],0);near(D[5*20+14],10);near(D[2*20+1],3*Math.SQRT2)
})
