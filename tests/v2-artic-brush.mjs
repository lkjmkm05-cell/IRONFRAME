import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../dist/t.js'
import {centers,specks,surfaceBrush} from '../dist/v2/artic/brush.js'

// 가로 n칸, 세로 n칸의 판을 삼각형으로 나누고 이웃 표를 함께 만든다.
function plate(n){
  const faces=[],p=(x,y)=>[x/n*2-1,y/n*2-1,0]
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)faces.push([p(x,y),p(x+1,y),p(x+1,y+1)],[p(x,y),p(x+1,y+1),p(x,y+1)])
  const near=new Int32Array(faces.length*3).fill(-1),edges=new Map()
  faces.forEach((f,i)=>f.forEach((a,k)=>{
    const key=[a,f[(k+1)%3]].map(String).sort().join('|'),e=3*i+k
    if(edges.has(key)){near[e]=edges.get(key);near[near[e]]=e}else edges.set(key,e)
  }))
  return {position:new Float32Array(faces.flat(2)),near,count:faces.length}
}
function view(){
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
  camera.position.z=4;camera.lookAt(0,0,0);camera.updateMatrixWorld()
  return camera
}

test('붓 자국에 둘러싸인 작은 빈틈만 메운다',()=>{
  const {near,count}=plate(20),gap=new Set([210,211,212]),done=new Set()
  for(let i=0;i<count;i++)if(!gap.has(i))done.add(i)
  assert.deepEqual(new Set(specks(near,i=>done.has(i),done)),gap)
  // 반만 칠했으면 남은 반쪽은 건드리지 않는다.
  const half=new Set(Array.from({length:count/2},(_,i)=>i))
  assert.deepEqual(specks(near,i=>half.has(i),half),[])
})
test('화면 한 점보다 작은 삼각형도 붓이 지나가면 칠한다',()=>{
  const {position,count}=plate(60),w=40,h=40,camera=view()
  const at=centers(position,camera,w,h)
  assert.ok(Math.abs(at[4*(count-1)]-w)<1&&at[4*(count-1)+1]<1)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(position,3))
  // 한 점에는 한 삼각형만 남는다는 점을 흉내 낸 그리기.
  const renderer={getRenderTarget:()=>null,setRenderTarget(){},render(){},readRenderTargetPixels(target,x,y,w,h,pixels){
    for(let f=0;f<count;f++){
      const px=Math.floor(at[4*f]),py=h-1-Math.floor(at[4*f+1])
      if(px<w&&py>=0)pixels.set([(f+1)&255,((f+1)>>8)&255,(f+1)>>16,255],4*(py*w+px))
    }
  }}
  const brush=surfaceBrush(renderer,geometry),hit=new Set()
  brush.sample(camera,w,h)
  brush.stamp(20,20,8,f=>hit.add(f))
  for(let f=0;f<count;f++)if(Math.hypot(at[4*f]-20,at[4*f+1]-20)<8)assert.ok(hit.has(f),String(f))
  for(const f of hit)assert.ok(Math.hypot(at[4*f]-20,at[4*f+1]-20)<10)
})
