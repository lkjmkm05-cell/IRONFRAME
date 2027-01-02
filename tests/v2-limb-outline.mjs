// 옆에서 보면 몸통이 팔 뒤로 겹치는 로봇에서 팔만 깎이는지, 선을 고치는 계산이 맞는지 본다.
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {carve} from '../dist/v2/reconstruction/visual-hull.js'
import {surfaceNets} from '../dist/v2/reconstruction/surface-nets.js'
import {propose,trim} from '../dist/v2/limb/outline.js'
import {stroke,enclose,frame} from '../dist/v2/limb/draw.js'
import {fit} from '../dist/v2/artic/fit.js'

const S=300,grid={size:120,extent:.68},two=f=>[f(1),f(-1)]
const box=(a,b,colour)=>({a,b,colour})
const grey=[130,115,105],blue=[30,90,200],white=[225,225,225],navy=[28,34,70]
// 몸통의 앞뒤 두께는 .24, 팔은 .07이다.
const robot=[box([0,.12,0],[.1,.19,.12],grey),box([0,-.1,0],[.1,.05,.12],grey),box([0,.36,0],[.05,.07,.05],blue),
  ...two(s=>box([s*.14,.25,0],[.06,.035,.04],blue)),...two(s=>box([s*.19,.15,0],[.035,.13,.035],blue)),...two(s=>box([s*.19,-.02,0],[.03,.04,.035],white)),
  ...two(s=>box([s*.07,-.27,0],[.045,.17,.05],blue)),...two(s=>box([s*.07,-.45,.04],[.045,.03,.1],navy))]
function meet({a,b},o,w){
  let low=-9,high=9
  for(let i=0;i<3;i++){
    if(Math.abs(w[i])<1e-9){if(Math.abs(o[i]-a[i])>=b[i])return -9;continue}
    const p=(a[i]-b[i]-o[i])/w[i],q=(a[i]+b[i]-o[i])/w[i]
    low=Math.max(low,Math.min(p,q));high=Math.min(high,Math.max(p,q))
  }
  return low<high?high:-9
}
function shoot(slot){
  const turn=slot===9?0:-(slot-1)*Math.PI/4,tilt=slot===9?Math.PI/2:0
  const c=Math.cos(turn),s=Math.sin(turn),C=Math.cos(tilt),T=Math.sin(tilt)
  const R=[[c,0,-s],[-s*T,C,-c*T],[s*C,T,c*C]],f=2.4/.62,D=2.4
  const matrix=new Float64Array([...[0,1,2].flatMap(k=>[f*R[0][k],f*R[1][k],0,-R[2][k]]),0,0,0,D])
  const mask=new Uint8Array(S*S),rgba=new Uint8ClampedArray(4*S*S)
  for(let v=0;v<S;v++)for(let u=0;u<S;u++){
    const a=(2*(u+.5)/S-1)/f,b=(1-2*(v+.5)/S)/f,i=v*S+u
    const o=R[2].map(v=>v*D),way=[0,1,2].map(k=>R[2][k]-a*R[0][k]-b*R[1][k])
    let near=-9,colour
    for(const p of robot){const d=meet(p,o,way);if(d>near){near=d;colour=p.colour}}
    if(colour){mask[i]=1;rgba.set([...colour,255],4*i)}
  }
  return {slot,matrix,mask,rgba,width:S,height:S,confidence:1}
}
function triangles(field){
  const m=surfaceNets(field,grid),n=m.indices.length,p=new Float32Array(8*n)
  for(let i=0;i<n;i++)for(let j=0;j<3;j++)p[3*i+j]=m.positions[3*m.indices[i]+j]
  return p
}
// 비스듬한 사진은 실제로는 어깨와 허리 장갑에 가려 팔 뒤를 깎지 못한다. 여기서는 빼서 같은 조건을 만든다.
const views=[1,3,5,7].map(shoot),whole=carve(views,grid),packed=triangles(whole),plan=fit(packed)
function thickness({rig,labels},packed,name){
  const k=rig.keys.indexOf(name)
  let low=9,high=-9
  // 어깨 장갑과 맞닿는 윗면은 빼고 잰다.
  labels.forEach((l,f)=>{if(l===k&&Math.max(packed[9*f+1],packed[9*f+4],packed[9*f+7])<.19)for(let i=2;i<9;i+=3){low=Math.min(low,packed[9*f+i]);high=Math.max(high,packed[9*f+i])}})
  return high-low
}

test('팔의 선을 찾아 그 밖만 깎으면 팔이 제 두께로 돌아온다',()=>{
  const lines=propose(packed,plan,views)
  assert.deepEqual(lines.map(l=>[l.side,l.slot,l.found]),[['R',3,true],['L',7,true]])
  for(const l of lines)for(let i=0;i<l.mask.length;i++)assert.ok(!l.mask[i]||l.allow[i],'배경은 팔이 아니다')
  const field=whole.slice(),rig=trim(field,grid,packed,plan,views,lines)
  assert.ok(rig)
  const next=triangles(field),made=fit(next,undefined,undefined,rig)
  for(const s of ['R','L'])for(const k of ['arm','fore']){
    assert.ok(thickness(plan,packed,k+s)>.17,'깎기 전에는 몸통만큼 두껍다 '+thickness(plan,packed,k+s))
    assert.ok(thickness(made,next,k+s)<.11,'깎은 뒤 '+k+s+' '+thickness(made,next,k+s))
  }
  assert.deepEqual([...new Set(made.labels)].sort(),[...new Set(plan.labels)].sort(),'사라진 파츠가 없다')
  // 몸통 가운데는 그대로다.
  for(let n=0;n<field.length;n++){
    const x=n%grid.size*2*grid.extent/(grid.size-1)-grid.extent
    if(Math.abs(x)<.08)assert.equal(field[n],whole[n])
  }
})
test('확인하지 않은 팔과 비거나 끊긴 선으로는 팔을 끊지 않는다',()=>{
  const [right,left]=propose(packed,plan,views)
  const same=whole.slice()
  assert.equal(trim(same,grid,packed,plan,views,[]),null)
  assert.equal(trim(same,grid,packed,plan,views,[{...right,mask:new Uint8Array(S*S)}]),null)
  assert.deepEqual(same,whole)
  const one=whole.slice(),rig=trim(one,grid,packed,plan,views,[right])
  assert.deepEqual(rig.pins.foreL,plan.rig.pins.foreL)
  // 가운데가 지워진 선: 그 높이는 깎지 않으므로 손까지 이어진다.
  const gap=left.mask.slice(),[,y0,,y1]=left.box,mid=Math.round((y0+y1)/2)
  gap.fill(0,(mid-4)*S,(mid+4)*S)
  const field=whole.slice()
  assert.ok(trim(field,grid,packed,plan,views,[{...left,mask:gap}]))
  for(let y=0;y<grid.size;y++){
    const at=y*2*grid.extent/(grid.size-1)-grid.extent
    if(at<-.03||at>.2)continue
    let solid=0
    for(let z=0;z<grid.size;z++)for(let x=0;x<grid.size;x++)if(x*2*grid.extent/(grid.size-1)-grid.extent>.17&&field[(z*grid.size+y)*grid.size+x]>0)solid++
    assert.ok(solid>6,'높이 '+at)
  }
})
test('손가락으로 더하고 빼고 둘러 그린 선은 기체 안에만 남는다',()=>{
  const area={width:50,height:40,allow:new Uint8Array(2000)},mask=new Uint8Array(2000)
  for(let i=0;i<2000;i++)area.allow[i]=i%50<30?1:0
  const count=m=>m.reduce((a,b)=>a+b,0)
  assert.equal(stroke(mask,area,[[10,10],[45,10]],3,1),true)
  assert.ok(mask[10*50+20]&&!mask[10*50+31]&&!mask[20*50+20])
  assert.equal(stroke(mask,area,[[10,10],[45,10]],3,1),false,'이미 칠한 곳은 바뀌지 않는다')
  const before=count(mask)
  stroke(mask,area,[[20,10]],3,0)
  assert.ok(count(mask)<before&&!mask[10*50+20])
  const ring=enclose(area,[[20,5],[45,5],[45,30],[20,30]])
  assert.equal(count(ring),250)
  assert.equal(enclose(area,[[1,1],[3,1],[2,3]]),null)
  assert.equal(enclose(area,[[1,1],[3,1]]),null)
  const f=frame([10,10,20,40],300,300)
  assert.ok(Math.abs(f.x+15*f.scale-150)<1e-6&&Math.abs(f.y+25*f.scale-150)<1e-6&&30*f.scale<300)
})
test('복원 작업은 화면의 답을 기다렸다가 이어서 만든다',async()=>{
  const read=name=>readFile(new URL('../dist/v2/'+name,import.meta.url),'utf8')
  const [app,page,worker,arms]=await Promise.all(['auto/app.js','auto/index.html','auto9/worker.js','auto/arms.js'].map(read))
  assert.match(worker,/postMessage\(\{arms\}\)/)
  assert.match(worker,/data\.lines/)
  assert.match(app,/data\.arms/)
  assert.match(app,/postMessage\(\{lines\}\)/)
  for(const [,id] of arms.matchAll(/\$\('(\w+)'\)/g))assert.ok(page.includes('id="'+id+'"'),id)
})
