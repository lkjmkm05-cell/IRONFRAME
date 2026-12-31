import test from 'node:test'
import assert from 'node:assert/strict'
import {bake,centerPlane} from '../dist/v2/artic/bake.js'
import {seamlessLabels} from '../dist/v2/artic/labels.js'
import {bounds,fromAtlas} from '../dist/v2/artic/photos.js'

// A flat 8×8 grid of quads facing +z at a given depth, x and y in [-.5,.5].
function sheet(z=0,n=8,x0=-.5,x1=.5,back=false){
  const out=[]
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=k=>x0+(x1-x0)*k/n,y=k=>-.5+k/n
    const a=[x(i),y(j),z],b=[x(i+1),y(j),z],c=[x(i),y(j+1),z],d=[x(i+1),y(j+1),z]
    for(const v of back?[a,c,b,c,d,b]:[a,b,c,c,b,d])out.push(...v)
  }
  return out
}
function pack(xyz){
  const packed=new Float32Array(xyz.length/9*24)
  packed.set(xyz)
  return packed
}
// An almost orthographic camera on +z (or −z). Its photograph has twice the
// resolution of the frame used for alignment.
const size=64
function view(paint,{from=1,mask=()=>1,scale=2,front=false,confidence=1}={}){
  const w=size*scale,data=new Uint8ClampedArray(4*w*w),m=new Uint8Array(size*size)
  for(let y=0;y<w;y++)for(let x=0;x<w;x++)data.set([...paint((x+.5)/w,(y+.5)/w),255],4*(y*w+x))
  for(let i=0;i<m.length;i++)m[i]=mask(i%size,i/size|0)?1:0
  return {width:size,height:size,mask:m,front,confidence,eye:[0,0,4*from],
    matrix:[from,0,0,0, 0,1,0,0, 0,0,-.25*from,-.25*from, 0,0,0,1],photo:{data,width:w,height:w,x:0,y:0,scale}}
}
function at(out,face,u,v){
  const n=out.packed.length/24,uv=out.packed.subarray(18*n),k=6*face,s=1-u-v
  const x=Math.floor((uv[k]*s+uv[k+2]*u+uv[k+4]*v)*out.width),y=Math.floor((uv[k+1]*s+uv[k+3]*u+uv[k+5]*v)*out.height)
  return [...out.data.subarray(4*(y*out.width+x),4*(y*out.width+x)+3)]
}
const close=(a,b,d=3)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<=d,a+' ≠ '+b))

test('stripes finer than the alignment frame survive, even beside a misaligned photograph',()=>{
  // One stripe is one alignment pixel wide, two pixels in the photograph.
  const stripes=shift=>x=>Math.floor((x+shift)*64)%2?[200,60,60]:[60,60,200]
  const packed=pack(sheet()),before=packed.slice()
  const out=bake(packed,[view(stripes(0),{front:true}),view(stripes(1/64))],{limit:512})
  assert.deepEqual(packed,before)
  assert.deepEqual(out.packed.slice(0,18*128),packed.slice(0,18*128))
  assert.equal(out.stats.photo,128)
  let pure=0,total=0
  for(let f=0;f<128;f++)for(const [u,v] of [[.2,.2],[.5,.2],[.2,.5],[.3,.3]]){
    const [r,,b]=at(out,f,u,v)
    total++
    if(Math.abs(r-b)>100)pure++
  }
  assert.ok(pure/total>.85,pure+'/'+total)
})

test('a covered surface never takes the colour of the part in front of it',()=>{
  const near=sheet(.3,8,-.5,0),far=sheet(0)
  const out=bake(pack([...near,...far]),[view(x=>x<.5?[220,20,20]:[20,200,20])],{limit:512})
  // The far sheet is hidden on the left and has no second photograph.
  for(let f=128;f<256;f++){
    const x=(f-128>>1)%8
    if(x>=5)close(at(out,f,.3,.3),[20,200,20])
  }
  assert.ok(out.stats.inferred+out.stats.mirrored>=60)
})

test('surfaces nobody photographed use the mirrored side, then their neighbours',()=>{
  // The left half is masked out of the only photograph. Colours vary with height.
  const paint=(x,y)=>[40,Math.round(40+180*y),90]
  const out=bake(pack(sheet()),[view(paint,{mask:x=>x>=32})],{limit:512})
  assert.ok(out.stats.mirrored>=48,JSON.stringify(out.stats))
  assert.equal(out.stats.unresolved,0)
  for(let f=0;f<128;f++){
    const row=f>>4,y=1-(.25+(row+.5)/16)
    close(at(out,f,.33,.33),paint(0,y),14)
  }
})

test('exposure differences are evened out and nothing is left unpainted',()=>{
  const flat=k=>()=>[120*k,100*k,90*k]
  const out=bake(pack(sheet()),[view(flat(1)),view(flat(1.2))],{limit:512})
  const [r]=at(out,40,.3,.3)
  assert.ok(r>124&&r<140,String(r))
  for(let i=3;i<out.data.length;i+=4)assert.equal(out.data[i],255)
  const none=bake(pack(sheet()),[view(flat(1),{mask:()=>0})],{limit:512})
  assert.equal(none.stats.unresolved,none.stats.vertices)
  close(at(none,3,.3,.3),[103,106,111])
})

test('detail is reduced, not dropped, when the texture limit is small',()=>{
  const paint=(x,y)=>[255*x,255*y,80]
  const out=bake(pack(sheet()),[view(paint)],{limit:64})
  assert.ok(out.width<=64&&out.height<=64&&out.stats.scale<2)
  close(at(out,0,.33,.33),[255*(.25+.33/16),255*(.75-.33/16),80],8)
  assert.deepEqual(bake(pack(sheet()),[view(paint)],{limit:64}),out)
})

test('bad sizes are refused',()=>{
  const v=view(()=>[1,2,3])
  assert.throws(()=>bake(new Float32Array(5),[v]))
  assert.throws(()=>bake(pack(sheet()),[]))
  assert.throws(()=>bake(pack(sheet()),[{...v,mask:v.mask.slice(1)}]))
  assert.throws(()=>fromAtlas({data:new Uint8ClampedArray(12),width:3,height:1},9))
})

test('labels stay together and change where two photographs agree',()=>{
  // A strip of ten faces. Photo 0 is slightly better on the left, 1 on the right.
  const n=10,index=new Uint32Array(3*n),near=new Int32Array(3*n).fill(-1),cost=new Float32Array(2*n)
  for(let f=0;f<n;f++){
    index.set([f,f+1,f+2],3*f)
    if(f){near[3*f]=3*(f-1)+1;near[3*(f-1)+1]=3*f}
    cost[2*f]=f<5?.1:.3;cost[2*f+1]=f<5?.3:.1
  }
  cost[2*2]=.45;cost[2*2+1]=.1
  // Both photographs show the same colour only around vertices 6 and 7.
  const sample=(l,v,out)=>out.fill(l&&v!==6&&v!==7?200:100)
  const out=[...seamlessLabels({cost,near,index,labels:2,sample,strength:.5})]
  const changes=out.flatMap((l,i)=>i&&l!==out[i-1]?[i]:[])
  assert.deepEqual(changes,[6])
  cost.fill(Infinity,0,2)
  assert.equal(seamlessLabels({cost,near,index,labels:2,sample})[0],-1)
})

test('the mirror plane ignores a part that only one side has',()=>{
  const points=[]
  for(let y=0;y<60;y++)for(let x=-20;x<=20;x++)points.push(.1+x/40,y/60,0)
  for(let x=20;x<30;x++)points.push(.1+x/40,.5,0)
  assert.ok(Math.abs(centerPlane(Float32Array.from(points))-.1)<.02)
})

test('photo bounds keep a margin and stay inside the picture',()=>{
  const m=new Uint8Array(20*10)
  m[3*20+1]=1;m[8*20+12]=1
  assert.deepEqual(bounds(m,20,10),{x0:0,y0:0,x1:17,y1:10})
})

test('the rim of a part in front does not stain the surface behind it',()=>{
  // Photograph 0 is misplaced by three pixels, so the red part spills over the
  // far sheet. Photograph 1 looks past the near part from the right.
  const near=sheet(.3,8,-.5,0),far=sheet(0,32)
  const spill=view(x=>x<.5+3/64?[220,20,20]:[20,200,20])
  const clean=view(()=>[20,200,20],{confidence:.6})
  clean.matrix[8]=-.5;clean.eye[0]=2
  const out=bake(pack([...near,...far]),[spill,clean],{limit:512})
  for(let f=128;f<128+2048;f++){
    const x=(f-128>>1)%32
    if(x>=17)close(at(out,f,.33,.33),[20,200,20],12)
  }
})
