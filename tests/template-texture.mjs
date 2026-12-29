import assert from 'node:assert/strict'
import {texture} from '../dist/v2/template/texture.js'

// Non-square camera. +Y up in model space, rows top to bottom in the atlas.
const width=48,height=32
const matrix=[1,0,0,0, 0,1,0,0, 0,0,-1,0, 0,0,0,1]
function views(test=()=>true){
  return Array.from({length:9},(_,k)=>{
    const mask=new Uint8Array(width*height),rgba=new Uint8ClampedArray(mask.length*4)
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const j=y*width+x
      mask[j]=Number(test(k,x,y))
      rgba.set(mask[j]?[3*x,4*y,25*k,255]:[253,254,255,255],j*4)
    }
    return {width,height,mask,rgba,matrix,eye:[0,0,2],confidence:1}
  })
}
const tri=(id,z=0)=>({id,position:new Float32Array([-.5,.5,z,-.5,-.5,z,.5,.5,z])})

{
  const part=tri('plate')
  const p=part.position.slice()
  const {width:w,height:h,data,coverage}=texture([part],views())
  assert.equal(w,3*width)
  assert.equal(h,3*height)
  assert(data instanceof Uint8ClampedArray)
  assert(part.uv instanceof Float32Array)
  assert.deepEqual(part.position,p)
  assert.deepEqual([...part.flag],[0,0,0])
  const coords=()=>Array.from(part.uv,(u,i)=>Math.round(u*(i%2?h:w)))
  assert.deepEqual(coords(),[12,8,12,24,36,8])
  assert.equal(coverage.plate.direct,1)
  assert.deepEqual(coverage.plate.area,[.5,0,0])
  assert.equal(coverage.plate.views[0],1)
  const top=texture([part],views(k=>k===8))
  assert.equal(top.coverage.plate.views[8],1)
  assert.deepEqual(coords(),[108,72,108,88,132,72])
  assert.deepEqual([...top.data.slice(4*(72*w+108),4*(72*w+108)+4)],[36,32,200,255])
}

{
  // No photo should transfer across overlapping plates, in either order.
  for(const reversed of [false,true]){
    const near=tri('near',.3),far=tri('far',-.1)
    const {coverage}=texture(reversed?[near,far]:[far,near],views())
    assert.equal(coverage.near.direct,1)
    assert.equal(coverage.far.unseen,1)
    assert.deepEqual([...far.flag],[2,2,2])
  }
  const near=tri('front',.1),far=tri('back',-.1),input=views()
  input[4].matrix=[-1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]
  input[4].eye=[0,0,-2]
  const {coverage}=texture([near,far],input)
  assert.equal(coverage.back.views[4],1)
  assert.equal(coverage.front.views[0],1)
  assert.equal(coverage.back.direct,1)
}

{
  const part=tri('partial')
  const {data,coverage}=texture([part],views((k,x)=>x<17))
  assert.equal(coverage.partial.estimated,1)
  assert.deepEqual([...part.flag],[1,1,1])
  assert(part.uv[0]*width*3<17)
  for(let i=0;i<data.length;i+=4)assert.notEqual(data[i],253)
  assert.equal(texture([tri('unknown')],views(()=>false)).coverage.unknown.unseen,1)
}

{
  // The same shared edge on one plate and on two independent hinges.
  const left=[-.5,.5,0,-.5,-.5,0,0,0,0]
  const right=[0,0,0,-.5,-.5,0,.5,-.5,0]
  const input=views((k,x,y)=>x<19&&y<15)
  const both={id:'both',position:new Float32Array([...left,...right])}
  const {coverage}=texture([both],input)
  assert.equal(coverage.both.estimated,2)
  const a={id:'a',position:left},b={id:'b',position:right}
  const split=texture([a,b],input)
  assert.equal(split.coverage.a.estimated,1)
  assert.equal(split.coverage.b.unseen,1)
}

{
  const estimated=tri('estimated'),absent=tri('absent')
  estimated.flag=new Uint8Array([0,1,0])
  absent.flag=new Uint8Array([2,2,2])
  assert.equal(texture([estimated],views()).coverage.estimated.estimated,1)
  assert.deepEqual([...estimated.flag],[1,1,1])
  assert.equal(texture([absent],views()).coverage.absent.unseen,1)
  assert.deepEqual([...absent.flag],[2,2,2])
}

assert.throws(()=>texture([],views().slice(1)),/9장/)
assert.throws(()=>texture([tri('x')],views().map(v=>({...v,width:2}))),/카메라/)
assert.throws(()=>texture([{id:'bad',position:[1,2,3]}],views()),/삼각형/)
assert.throws(()=>texture([{...tri('bad'),flag:[1,1]}],views()),/표시/)
