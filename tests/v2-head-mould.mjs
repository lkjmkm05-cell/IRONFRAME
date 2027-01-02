// 옆 사진에서 어깨가 머리를 가린 로봇의 머리를 둥근 틀과 긴 틀로 제자리에 만드는지 본다.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {carve} from '../dist/v2/reconstruction/visual-hull.js'
import {classifier} from '../dist/v2/artic/divisions.js'
import {mouldHead,measure,bodyFrame} from '../dist/v2/head/mould.js'

const S=340,grid={size:112,extent:.68},step=2*grid.extent/(grid.size-1)
const rotate=(turn,tilt)=>{
  const c=Math.cos(turn),s=Math.sin(turn),C=Math.cos(tilt),T=Math.sin(tilt)
  return [[c,0,-s],[-s*T,C,-c*T],[s*C,T,c*C]] // 오른쪽, 위, 카메라 쪽
}
// 점 o에서 방향 w로 나아간 직선이 도형에 마지막으로 닿는 거리. 카메라에 가장 가까운 면이다.
const inBox=([a,b])=>(o,w)=>{
  let low=-9,high=9
  for(let i=0;i<3;i++){
    if(Math.abs(w[i])<1e-9){if(Math.abs(o[i]-a[i])>=b[i])return -9;continue}
    const p=(a[i]-b[i]-o[i])/w[i],q=(a[i]+b[i]-o[i])/w[i]
    low=Math.max(low,Math.min(p,q));high=Math.min(high,Math.max(p,q))
  }
  return low<high?high:-9
}
const inBall=([a,b])=>(o,w)=>{
  let A=0,B=0,C=-1
  for(let i=0;i<3;i++){const p=(o[i]-a[i])/b[i],q=w[i]/b[i];A+=q*q;B+=p*q;C+=p*p}
  const D=B*B-A*C
  return D>0?(-B+Math.sqrt(D))/A:-9
}
// 얼굴은 z=.04에서 끝나고 가슴은 z=.13까지 나온다. 넓은 어깨가 옆에서 머리를 가린다.
function robot({crest=false,shoulders=true,head=[225,225,230]}={}){
  return [
    [inBox([[0,0,.02],[.1,.18,.11]]),[40,70,200]],
    [inBox([[0,-.3,0],[.1,.16,.05]]),[60,60,70]],
    ...shoulders?[[inBox([[.19,.21,.02],[.06,.17,.14]]),[40,70,200]],[inBox([[-.19,.21,.02],[.06,.17,.14]]),[40,70,200]],
      [inBox([[0,.1,.02],[.24,.05,.1]]),[40,70,200]]]:[],
    [inBall([[0,.25,0],[.045,.07,.045]]),head],
    [inBox([[0,.24,.036],[.012,.008,.01]]),[200,30,30]],
    ...crest?[[inBox([[0,.27,-.16],[.03,.02,.14]]),head]]:[]
  ]
}
// 카메라에 가장 가까운 도형의 색을 찍는다.
function shoot(parts,slot){
  const turn=slot===9?0:(slot-1)*Math.PI/4,R=rotate(turn,slot===9?Math.PI/2:0),f=2.4/.62,D=2.4 // D는 카메라까지의 거리
  const matrix=new Float64Array([...[0,1,2].flatMap(c=>[f*R[0][c],f*R[1][c],0,-R[2][c]]),0,0,0,D])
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
const shots=options=>[1,2,3,4,5,6,7,8,9].map(slot=>shoot(robot(options),slot))
const at=(field,x,y,z)=>{const n=v=>Math.round((v+grid.extent)/step);return field[(n(z)*grid.size+n(y))*grid.size+n(x)]}
const front=(field,y)=>{for(let z=.3;z>-.3;z-=step/2)if(at(field,0,y,z)>0)return z}
const ghost=field=>{ // 머리와 어깨 사이, 비스듬한 사진에서는 얼굴에 가려 비어 보이는 곳
  let n=0
  for(let x=-.1;x<=.1;x+=step)for(let y=.27;y<.31;y+=step)for(let z=.05;z<.12;z+=step)if(Math.abs(x)>.05&&at(field,x,y,z)>0)n++
  return n
}
const plain=shots(),crested=shots({crest:true}),clear=shots({shoulders:false})
const hull=views=>carve(views,grid)

test('어깨에 가린 머리는 얼굴 앞의 채움을 깎아 몸 가운데에 둔다',()=>{
  const field=hull(plain)
  assert(front(field,.24)>.1,'윤곽만으로는 얼굴이 가슴 앞까지 나온다')
  const chest=front(field,.05),pad=at(field,.19,.25,.1)
  const mould=mouldHead(field,grid,plain)
  assert.equal(mould.kind,'round')
  assert(Math.abs(mould.x)<.01&&Math.abs(mould.front-.045)<.02&&mould.back<-.02)
  assert(Math.abs(front(field,.24)-.045)<.025,'얼굴이 제자리로 온다')
  assert(at(field,0,.25,0)>0,'머리는 남는다')
  assert.equal(front(field,.05),chest)
  assert.equal(at(field,.19,.25,.1),pad,'어깨는 그대로다')
})
test('위에서 뒤로 긴 장식이 보이면 긴 틀을 쓰고 장식을 남긴다',()=>{
  const field=hull(crested),mould=mouldHead(field,grid,crested)
  assert.equal(mould.kind,'long')
  assert(front(field,.24)<.08)
  for(const z of [-.1,-.2,-.27])assert(at(field,0,.27,z)>0,'장식 '+z)
})
test('옆 사진에 머리가 보이는 로봇은 바꾸지 않는다',()=>{
  const field=hull(clear),before=field.slice()
  assert.equal(mouldHead(field,grid,clear),null)
  assert.deepEqual(field,before)
})
test('직접 고른 틀을 따르고 쓰지 않기를 고르면 그대로 둔다',()=>{
  const none=hull(plain),before=none.slice()
  assert.equal(mouldHead(none,grid,plain,'none'),null)
  assert.deepEqual(none,before)
  assert.equal(mouldHead(hull(plain),grid,plain,'long').kind,'long')
  assert.equal(mouldHead(hull(crested),grid,crested,'round').kind,'round')
})
test('윗면 사진이 없거나 머리 색이 몸과 같으면 바꾸지 않는다',()=>{
  assert.equal(mouldHead(hull(plain),grid,plain.slice(0,8)),null)
  const same=shots({head:[40,70,200]}),field=hull(same)
  const mould=measure(same,bodyFrame(field,grid))
  assert(!mould||mould.width<.15,'몸까지 머리로 보지 않는다')
})
test('목보다 내려온 얼굴은 머리로, 그 앞뒤와 옆은 가슴으로 나눈다',()=>{
  const pins={root:[0,-.1,0],chest:[0,0,0],head:[0,.25,.03]}
  for(const s of ['R','L'])for(const k of ['thigh','shin','foot','arm','fore','hand'])pins[k+s]=[0,-.2,0]
  const rig={pins,cuts:{R:{legTop:-.1},L:{legTop:-.1}},ground:-.5,height:1,anatomy:{joinedArms:true,gaps:[],defaultGap:[-.2,.2],axis:0,headHalf:.085,packHalf:.1}}
  assert.equal(classifier(rig)(0,.2,.04),'chest')
  rig.anatomy.face={drop:.07,half:.04,front:.05,back:-.05}
  const part=classifier(rig)
  assert.equal(part(0,.3,-.2),'head','긴 장식')
  assert.equal(part(0,.2,.04),'head')
  assert.equal(part(0,.27,.04),'head')
  for(const p of [[0,.2,.1],[0,.2,-.04],[.06,.2,.04],[0,.17,.04],[0,.27,.1]])assert.equal(part(...p),'chest')
  rig.anatomy.face.tip=.01
  assert.equal(classifier(rig)(.03,.19,.04),'chest','뾰족한 턱 옆')
  assert.equal(classifier(rig)(.03,.245,.04),'head')
  rig.anatomy.face.rear=-.07
  assert.equal(classifier(rig)(0,.3,-.2),'chest','둥근 머리 뒤의 등짐')
})
test('화면에서 고른 틀이 복원과 관절 나누기까지 전해진다',async()=>{
  const read=f=>readFile(new URL('../dist/v2/'+f,import.meta.url),'utf8')
  const [app,page,worker,recover,artic]=await Promise.all(['auto/app.js','auto/index.html','auto9/worker.js','auto9/recover.js','artic/worker.js'].map(read))
  for(const value of ['auto','round','long','none'])assert(page.includes('<option value="'+value+'">'))
  assert.match(app,/postMessage\(\{files,skip,head:\$\('headShape'\)\.value\}\)/)
  assert.match(worker,/restoreNine\(files,\{progress,skip,head\}\)/)
  assert.match(recover,/reconstruct\(views,\{[^}]*\bhead\}\)/)
  assert.match(artic,/fit\(packed,summary\.head\)/)
})
