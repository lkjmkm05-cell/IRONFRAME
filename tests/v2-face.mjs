import test from 'node:test'
import assert from 'node:assert/strict'
import {align,at,least} from '../dist/v2/artic/closeup.js'
import {headBox,tile,gather} from '../dist/v2/artic/faces.js'

// 0~1 평면에 그린 얼굴. 좌우가 다르고 가는 선이 있다.
function paint(x,y,hue=0){
  const spot=(a,b,r)=>Math.hypot(x-a,y-b)<r
  let c=[205,208,214]
  if(Math.abs(x-.5)>.3||y<.12||y>.9)c=[40,70,170]
  if(y>.3&&y<.38&&x>.28&&x<.72)c=[25,26,30]
  if(spot(.62,.34,.03))c=[240,60,140]
  if(Math.abs(x-.5)<.5*(.3-Math.abs(y-.2))&&y<.27)c=[215,30,40]
  if(y>.55&&y<.75&&x>.4&&x<.62)c=[230,180,40]
  if(Math.abs(y-.66)<.006&&x>.42&&x<.6)c=[20,20,20]
  if(spot(.36,.6,.035))c=[30,140,70]
  return hue?[c[1],c[2],c[0]].map((v,i)=>(x*9+y*(7+i)|0)%2?v:255-v):c
}
function draw(width,height,to,tone=v=>v,hue=0){
  const data=new Uint8ClampedArray(4*width*height).fill(255)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const sum=[0,0,0]
    for(const [i,j] of [[.25,.25],[.75,.25],[.25,.75],[.75,.75]]){
      const c=paint(...to((x+i)/width,(y+j)/width),hue)
      for(let k=0;k<3;k++)sum[k]+=c[k]/4
    }
    for(let k=0;k<3;k++)data[4*(y*width+x)+k]=tone(sum[k],k)
  }
  return {data,width,height}
}
const front={...draw(200,200,(x,y)=>[x,y]),kept:new Uint8Array(200*200).fill(1)}
// 기울이고 원근을 준 근접 사진. 사진의 점에서 얼굴의 점으로 가는 식과 그 역이다.
const turn=.09,size=.86,lean=.12
const toFace=(u,v)=>{const a=u-.52,b=v-.66,x=(a*Math.cos(turn)+b*Math.sin(turn))/size*.8,y=(-a*Math.sin(turn)+b*Math.cos(turn))/size*.8,w=1-lean*x;return [.5+x/w,.5+y/w]}

test('기울고 색이 다른 근접 사진을 정면 얼굴에 맞춘다',()=>{
  const close=draw(480,640,toFace,(v,k)=>v*[1.1,1,.85][k]+6),r=align(front,close)
  assert.ok(r.m&&r.score>.85,'score '+r.score)
  for(const [u,v] of [[.5,.66],[.4,.5],[.62,.75],[.35,.7]]){
    const [x,y]=toFace(u,v),[a,b]=at(r,x,y)
    assert.ok(Math.hypot(a-u,b-v)<.012,`${u},${v} -> ${a},${b}`)
  }
})
test('다른 사진은 맞지 않는다고 알린다',()=>{
  const r=align(front,draw(480,640,toFace,undefined,1))
  assert.ok(!r.m&&r.score<least)
})
const view=(w,h)=>({slot:1,width:w,height:h,matrix:[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1],room:new Float32Array(w*h).fill(9),amount:new Float32Array(w*h),gain:[1,1,1]})
test('머리 표면이 있는 자리만 잘라 낸다',()=>{
  const packed=[],labels=[]
  for(let i=0;i<60;i++){
    labels.push(i<40?1:0)
    for(let k=0;k<3;k++)packed.push(i<40?-.2+.4*((i*7+k*3)%11)/10:.9,i<40?.5+.3*((i*5+k)%9)/8:-.9,0)
  }
  const rig={keys:['waist','head'],height:2,pins:{head:[0,.5,0]}}
  const box=headBox(Float32Array.from(packed),labels,rig,view(200,200))
  assert.ok(box.x<=80&&box.x+box.w>=120&&box.y<=20&&box.y+box.h>=50)
  assert.ok(box.w<100&&box.h<60)
  const on=(x,y)=>box.on[(y-box.y)*box.w+x-box.x]
  assert.ok(on(100,35)&&!on(box.x+1,box.y+1),'머리 면이 놓인 화소만 표시한다')
  assert.equal(headBox(Float32Array.from(packed),labels.map(()=>0),rig,view(200,200)),null)
})
const box={x:0,y:0,w:100,h:100,on:new Uint8Array(10000).fill(1)},small=draw(100,100,(x,y)=>[x,y]),place=[1/100,1/100,0,0]
const mix=(x,y,c)=>{
  const u=Math.max(0,Math.min(98.99,x/2-.25)),v=Math.max(0,Math.min(98.99,y/2-.25)),i=u|0,j=v|0,at=(a,b)=>small.data[4*((j+b)*100+i+a)+c]
  return (at(0,0)*(1-u+i)+at(1,0)*(u-i))*(1-v+j)+(at(0,1)*(1-u+i)+at(1,1)*(u-i))*(v-j)
}
const restored=t=>{
  let far=0,n=0
  for(let y=40;y<160;y++)for(let x=40;x<160;x++){
    const k=4*(y*200+x)
    for(let c=0;c<3;c++){far+=Math.abs(mix(x,y,c)+2*(t.data[k+c]-128)-front.data[k+c]);n++}
  }
  return far/n
}
test('칸에 담은 차이를 더하면 원본의 또렷한 얼굴이 된다',()=>{
  const flat={data:new Uint8ClampedArray(front.data.length).fill(128)}
  const t=tile({box,photo:front,view:view(100,100),board:small,place})
  assert.equal(t.match,null)
  assert.ok(restored(t)<.6*restored(flat),restored(t)+' / '+restored(flat))
  // 가장자리에서는 차이가 0이라 경계가 보이지 않는다.
  for(let x=0;x<200;x++)for(let c=0;c<3;c++)assert.equal(t.data[4*x+c],128)
})
test('흐린 정면 사진은 근접 사진으로 또렷해지고, 맞지 않는 사진은 얼굴을 바꾸지 않는다',()=>{
  const data=front.data.slice()
  for(let y=4;y<196;y++)for(let x=4;x<196;x++)for(let c=0;c<3;c++){
    let s=0
    for(let j=-4;j<=4;j+=2)for(let i=-4;i<=4;i+=2)s+=front.data[4*((y+j)*200+x+i)+c]
    data[4*(y*200+x)+c]=s/25
  }
  const photo={data,width:200,height:200},args={box,photo,view:view(100,100),board:small,place}
  const plain=tile(args),near=tile({...args,close:draw(480,640,toFace)}),other=tile({...args,close:draw(480,640,toFace,undefined,1)})
  assert.ok(near.match>least&&!(other.match>0),near.match+' '+other.match)
  assert.deepEqual(other.data,plain.data)
  // 머리 면이 없는 자리에는 근접 사진을 쓰지 않는다.
  const beside=tile({...args,box:{...box,on:new Uint8Array(10000)},close:draw(480,640,toFace)})
  assert.ok(beside.match>least)
  assert.deepEqual(beside.data,plain.data)
  assert.ok(restored(near)<.8*restored(plain),restored(near)+' / '+restored(plain))
})
test('모은 칸의 좌표가 사진 모음의 얼굴 자리와 맞는다',()=>{
  const t=(w,h,v)=>({layer:0,box:{x:20,y:10,w:40,h:20},place:[.01,.02,.1,.2],width:w,height:h,data:new Uint8ClampedArray(4*w*h).fill(v)})
  const r=gather([t(40,20,10),{...t(20,30,200),layer:2}])
  assert.deepEqual(r.tiles.map(v=>v.layer),[0,2])
  for(const {from,to} of r.tiles){
    // 사진 모음 안 얼굴 자리의 왼쪽 위와 오른쪽 아래
    for(const [X,Y,e] of [[20,10,0],[60,30,1]]){
      assert.ok(Math.abs((X*.01+.1-from[0])*from[2]-e)<1e-9)
      assert.ok(Math.abs((Y*.02+.2-from[1])*from[3]-e)<1e-9)
    }
    assert.ok(to[0]>0&&to[0]+to[2]<1&&to[1]>0&&to[1]+to[3]<1)
  }
  const at=(x,y)=>r.data[4*(y*r.width+x)],px=({to})=>[Math.round(to[0]*r.width),Math.round(to[1]*r.height)]
  assert.equal(at(...px(r.tiles[0])),10);assert.equal(at(...px(r.tiles[1])),200)
  assert.equal(at(0,0),128)
})
