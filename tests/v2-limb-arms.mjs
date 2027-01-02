// 팔 바로 뒤에 넓은 날개가 있는 로봇과 다리가 짧고 머리가 넓은 로봇에서도 양팔이 나뉘는지 본다.
import assert from 'node:assert/strict'
import test from 'node:test'
import {carve} from '../dist/v2/reconstruction/visual-hull.js'
import {surfaceNets} from '../dist/v2/reconstruction/surface-nets.js'
import {bodyFrame} from '../dist/v2/head/mould.js'
import {measureArms,uncover} from '../dist/v2/limb/arms.js'
import {ease,turning} from '../dist/v2/auto9/ease.js'
import {angles,eased} from '../dist/v2/auto9/guard.js'
import {fit} from '../dist/v2/artic/fit.js'

const S=300,grid={size:120,extent:.68},step=2*grid.extent/(grid.size-1)
const navy=[28,34,70],blue=[30,90,200],white=[225,225,225],grey=[130,115,105],brown=[125,45,60]
const two=f=>[f(1),f(-1)]
const inBox=(a,b)=>(o,w)=>{
  let low=-9,high=9
  for(let i=0;i<3;i++){
    if(Math.abs(w[i])<1e-9){if(Math.abs(o[i]-a[i])>=b[i])return -9;continue}
    const p=(a[i]-b[i]-o[i])/w[i],q=(a[i]+b[i]-o[i])/w[i]
    low=Math.max(low,Math.min(p,q));high=Math.min(high,Math.max(p,q))
  }
  return low<high?high:-9
}
const inBall=(a,b)=>(o,w)=>{
  let A=0,B=0,C=-1
  for(let i=0;i<3;i++){const p=(o[i]-a[i])/b[i],q=w[i]/b[i];A+=q*q;B+=p*q;C+=p*p}
  const D=B*B-A*C
  return D>0?(-B+Math.sqrt(D))/A:-9
}
function shoot(parts,slot){
  const turn=slot===9?0:-(slot-1)*Math.PI/4,tilt=slot===9?Math.PI/2:0
  const c=Math.cos(turn),s=Math.sin(turn),C=Math.cos(tilt),T=Math.sin(tilt)
  const R=[[c,0,-s],[-s*T,C,-c*T],[s*C,T,c*C]],f=2.4/.62,D=2.4
  const matrix=new Float64Array([...[0,1,2].flatMap(k=>[f*R[0][k],f*R[1][k],0,-R[2][k]]),0,0,0,D])
  const mask=new Uint8Array(S*S),rgba=new Uint8ClampedArray(4*S*S)
  for(let v=0;v<S;v++)for(let u=0;u<S;u++){
    const a=(2*(u+.5)/S-1)/f,b=(1-2*(v+.5)/S)/f,i=v*S+u
    const o=R[2].map(v=>v*D),way=[0,1,2].map(k=>R[2][k]-a*R[0][k]-b*R[1][k])
    let near=-9,colour
    for(const [meet,c] of parts){const d=meet(o,way);if(d>near){near=d;colour=c}}
    if(colour){mask[i]=1;rgba.set([...colour,255],4*i)}
  }
  return {slot,matrix,mask,rgba,width:S,height:S,confidence:1}
}
const shots=parts=>[1,2,3,4,5,6,7,8,9].map(slot=>shoot(parts,slot))
function triangles(field){
  const m=surfaceNets(field,grid),n=m.indices.length,p=new Float32Array(8*n)
  for(let i=0;i<n;i++)for(let j=0;j<3;j++)p[3*i+j]=m.positions[3*m.indices[i]+j]
  return p
}
// 한 부품의 면들이 차지하는 상자
function region({rig,labels},packed,name){
  const low=[9,9,9],high=[-9,-9,-9],k=rig.keys.indexOf(name)
  labels.forEach((l,f)=>{if(l===k)for(let i=0;i<9;i++){low[i%3]=Math.min(low[i%3],packed[9*f+i]);high[i%3]=Math.max(high[i%3],packed[9*f+i])}})
  return {low,high}
}
const legs=[...two(s=>[inBox([s*.1,-.25,0],[.05,.2,.05]),blue]),...two(s=>[inBox([s*.1,-.44,.05],[.05,.03,.11]),navy])]
// 팔은 날개보다 앞에 있고, 정면에서는 팔 둘레가 모두 날개로 채워져 보인다.
const winged=[[inBox([0,.1,0],[.09,.17,.07]),grey],[inBox([0,-.04,0],[.13,.04,.06]),grey],...legs,
  [inBall([0,.34,.02],[.05,.1,.05]),blue],...two(s=>[inBox([s*.15,.23,.04],[.08,.03,.05]),blue]),
  ...two(s=>[inBox([s*.19,.11,.05],[.045,.1,.045]),blue]),...two(s=>[inBox([s*.19,-.02,.05],[.035,.04,.035]),white]),
  ...two(s=>[inBox([s*.25,.09,-.1],[.17,.15,.03]),navy])]

test('날개 앞에 놓인 팔을 사진의 색으로 찾아 날개와 따로 나눈다',()=>{
  const views=shots(winged),field=carve(views,grid),body=bodyFrame(field,grid)
  const limbs=measureArms(views,body)
  assert.ok(limbs,'양팔을 찾아야 한다')
  for(const [s,sign] of [['R',-1],['L',1]]){
    const mid=limbs.arms[s][limbs.arms[s].length>>1]
    assert.ok(Math.abs(mid.left-(sign*.19-.045))<.02&&Math.abs(mid.right-(sign*.19+.045))<.02,JSON.stringify(mid))
    assert.ok(Math.abs(mid.back-.005)<.03,JSON.stringify(mid))
  }
  assert.ok(uncover(field,grid,views,limbs,body)>0)
  const packed=triangles(field),made=fit(packed,undefined,limbs.arms)
  for(const s of ['R','L']){
    for(const k of ['arm','fore','hand'])assert.ok(made.labels.includes(made.rig.keys.indexOf(k+s)),k+s)
    const wing=region(made,packed,'wing'+s),fore=region(made,packed,'fore'+s)
    assert.ok(Math.max(Math.abs(wing.low[0]),Math.abs(wing.high[0]))>.38,'날개 끝은 날개로 남는다')
    assert.ok(Math.max(Math.abs(fore.low[0]),Math.abs(fore.high[0]))<.27,'팔뚝에 날개가 붙지 않는다')
    assert.ok(made.rig.pins['hand'+s][1]<.06&&made.rig.pins['hand'+s][1]>-.07)
  }
})
test('날개가 없거나 팔과 색이 같으면 사진으로 팔을 재지 않는다',()=>{
  const plain=shots(winged.slice(0,-2)),same=shots(winged.map(([m,c])=>[m,c===navy?blue:c]))
  for(const views of [plain,same])assert.equal(measureArms(views,bodyFrame(carve(views,grid),grid)),null)
})

const u=.0016,Y=v=>(v-282)*u,ball=(x,y,z,a,b,c,colour)=>[inBall([x*u,Y(y),z*u],[a*u,b*u,c*u]),colour]
// 짧은 다리 바로 바깥으로 긴 팔이 내려오고 머리가 어깨만큼 넓다.
const squat=[ball(0,505,0,105,60,100,brown),ball(0,440,0,70,20,65,navy),ball(0,385,0,92,52,72,grey),ball(0,295,0,64,100,66,grey),
  ...two(s=>ball(s*112,390,0,40,36,38,grey)),...two(s=>ball(s*130,345,0,34,38,34,brown)),...two(s=>ball(s*155,290,5,48,48,46,brown)),
  ...two(s=>ball(s*190,225,10,30,58,28,navy)),...two(s=>ball(s*72,225,0,38,62,38,brown)),...two(s=>ball(s*105,125,0,46,66,46,brown)),
  ...two(s=>ball(s*110,35,18,62,34,80,grey))]
test('짧은 다리를 팔로 잡지 않고 넓은 머리를 통째로 나눈다',()=>{
  const packed=triangles(carve(shots(squat),grid)),made=fit(packed),{pins}=made.rig
  for(const s of ['R','L']){
    assert.ok(pins['hand'+s][1]>Y(150),'손은 다리까지 내려가지 않는다')
    for(const k of ['hand','shin','foot'])assert.ok(made.labels.includes(made.rig.keys.indexOf(k+s)),k+s)
  }
  assert.ok(Math.abs(pins.handR[1]-pins.handL[1])<.04,'양손의 높이가 비슷하다')
  const {low,high}=region(made,packed,'head')
  assert.ok(high[0]-low[0]>.25,'머리 폭 '+(high[0]-low[0]))
})

test('공처럼 둥근 몸은 뚜껑과 귀를 머리로, 바닥까지 닿는 팔을 다리와 따로 나눈다',()=>{
  const cyan=[110,190,235],b=(x,y,z,a,c,d)=>[inBall([x,y,z],[a,c,d]),cyan]
  // 배와 뚜껑 사이에 홈이 있고 귀는 떨어져 옆으로 나온다. 팔은 발 높이까지 벌어져 내려온다.
  const round=[b(0,.1,0,.25,.25,.25),b(0,.3,0,.21,.14,.21),...two(s=>b(s*.24,.33,0,.1,.022,.07)),b(0,-.14,0,.1,.08,.09),
    ...two(s=>b(s*.3,.15,0,.06,.06,.06)),...[0,1,2,3,4,5,6,7].flatMap(i=>two(s=>b(s*(.32+.022*i),.07-.066*i,0,.035,.05,.04))),
    ...two(s=>b(s*.1,-.27,0,.05,.14,.06)),...two(s=>[inBox([s*.1,-.43,.04],[.06,.03,.1]),cyan])]
  const packed=triangles(carve(shots(round),grid)),made=fit(packed),{pins,cuts,anatomy}=made.rig
  assert.equal(anatomy.rear,null,'둥근 등은 등짐이 아니다')
  for(const s of ['R','L']){
    assert.ok(cuts[s].end<-.35,'팔을 손끝까지 따라간다 '+cuts[s].end)
    assert.ok(Math.abs(pins['hand'+s][0])>.35&&Math.abs(pins['foot'+s][0])<.16,'손과 발이 섞이지 않는다')
    for(const k of ['hand','thigh','shin','foot'])assert.ok(made.labels.includes(made.rig.keys.indexOf(k+s)),k+s)
  }
  const head=region(made,packed,'head')
  assert.ok(head.low[0]<-.3&&head.high[0]>.3,'귀까지 머리다')
  assert.ok(pins.head[1]>.1&&pins.head[1]<.3,'목 '+pins.head[1])
})

const pose=(a,e=.1,error=.5)=>({params:[0,0,0,a,e,0],error,matrix:new Float64Array(16)})
const ring=skew=>[...Array.from({length:8},(_,i)=>pose(-i*Math.PI/4+(i===3?skew:0))),pose(0,Math.PI/2)]
test('한 장이 25도 어긋난 것은 받아들이고 순서가 뒤바뀐 사진은 받아들이지 않는다',()=>{
  const near=ring(-.44),swapped=ring(0);[swapped[2],swapped[3]]=[swapped[3],swapped[2]]
  assert.ok(angles(near)[3].outlier&&!angles(near,eased)[3].outlier)
  assert.ok(turning(near)&&!turning(swapped))
  const views=ring(0).map((_,i)=>({slot:i+1,width:100,height:100,mask:Uint8Array.from({length:1e4},(_,k)=>+(k%100>20&&k%100<80))}))
  assert.ok(ease(views,()=>near))
  assert.equal(ease(views,()=>swapped),null)
  assert.equal(ease([...views.slice(0,8),null],()=>near),null)
})
