import test from 'node:test'
import assert from 'node:assert/strict'
import {cut} from '../dist/v2/auto9/cut.js'
import {cutNine} from '../dist/v2/auto9/refine.js'

const width=192,height=256
const at=(x,y)=>y*width+x

// A neutral wall lets the foreground score and the image boundary vary
// independently. Rectangles use half-open coordinates.
function rect(view,x0,y0,x1,y1,rgb,score){
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const i=at(x,y)
    view.rgba.set([...rgb,255],4*i)
    view.prob[i]=score
  }
}
const wall=[117,117,117],plate=[216,216,216],detail=[196,167,87]
function subject(overhead=false){
  const rgba=new Uint8ClampedArray(4*width*height),prob=new Uint8Array(width*height)
  const view={width,height,rgba,prob}
  rect(view,0,0,width,height,wall,0)
  if(overhead)rect(view,52,104,140,152,plate,255)
  else{
    rect(view,62,24,130,145,plate,255)
    rect(view,62,145,82,230,plate,255)
    rect(view,110,145,130,230,plate,255)
  }
  return view
}

test('an upright ring preserves a shallow overhead view and distinguishes recoverable from missing evidence',()=>{
  const images=Array.from({length:8},()=>subject())
  const overhead=subject(true)
  images.push(overhead)
  // Both short views have the same score map. Only one has a real edge
  // around the upper section. Never borrow its shape for the other.
  rect(images[1],62,24,130,145,plate,0)
  rect(images[6],62,24,130,145,wall,0)
  const {masks,audits}=cutNine(images)
  assert.equal(masks.length,9)
  assert.equal(audits.length,9)
  for(const mask of masks){
    assert.equal(mask.length,width*height)
    assert.ok(mask.every(v=>v===0||v===1))
  }
  for(const i of [0,2,3,4,5,7,8]){
    assert.deepEqual(audits[i].flags,[])
    assert.equal(audits[i].unresolved,false)
    assert.equal(audits[i].added+audits[i].removed,0)
  }
  assert.equal(audits[8].after,48)
  assert.equal(masks[8][at(95,128)],1)
  assert.equal(masks[8][at(95,70)],0)
  assert.ok(audits[1].flags.length>0)
  assert.ok(audits[1].added>0)
  assert.equal(audits[1].unresolved,false)
  assert.deepEqual(masks[1],masks[0])
  assert.ok(audits[6].flags.length>0)
  assert.equal(audits[6].unresolved,true)
  assert.equal(masks[6][at(95,70)],0)
})

test('detached foreground needs proximity, contrast and saliency; the air gap stays empty',()=>{
  const view=subject()
  rect(view,35,56,49,81,detail,220)    // near and supported
  rect(view,154,56,168,81,detail,220)  // too far away
  rect(view,143,105,157,130,detail,0)  // only colour contrast
  rect(view,35,105,49,130,wall,220)    // only saliency
  const [original]=cut([view])
  const {masks,audits}=cutNine([view,...Array.from({length:7},()=>subject()),subject(true)])
  assert.equal(original[at(40,64)],0)
  assert.equal(masks[0][at(40,64)],1)
  assert.equal(audits[0].detached,1)
  assert.equal(audits[0].added,14*25)
  assert.equal(audits[0].removed,0)
  for(let x=49;x<62;x++)assert.equal(masks[0][at(x,64)],0)
  for(const [x,y] of [[160,64],[149,115],[40,115]])assert.equal(masks[0][at(x,y)],0)
})

test('a connected flat floor spill is removed without trimming the feet',()=>{
  const floor=subject()
  rect(floor,38,190,154,230,wall,170)
  for(const x of [62,110])rect(floor,x,190,x+20,230,plate,255)
  const [original]=cut([floor])
  assert.equal(original[at(96,210)],1)
  const {masks,audits}=cutNine([subject(),floor,...Array.from({length:6},()=>subject()),subject(true)])
  assert.ok(audits[1].flags.length>0)
  assert.ok(audits[1].removed>0)
  assert.equal(audits[1].uncertain,false)
  assert.equal(masks[1][at(96,210)],0)
  assert.deepEqual(masks[1],masks[0])
})
