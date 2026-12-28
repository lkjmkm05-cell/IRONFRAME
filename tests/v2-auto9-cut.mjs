import test from 'node:test'
import assert from 'node:assert/strict'
import {cut} from '../dist/v2/auto9/cut.js'
import {restoreNine} from '../dist/v2/auto9/recover.js'

function scene(channel){
  const width=144,height=192,n=width*height
  const rgba=new Uint8ClampedArray(4*n),prob=new Uint8Array(n)
  for(let i=0;i<n;i++){
    const x=i%width,y=i/width|0
    const body=x>=44&&x<100&&y>=20&&y<171
    const gap=x>=64&&x<80&&y>=105
    const rgb=[128,128,128]
    rgb[channel]=215
    rgba.set(body&&!gap?[238,238,238,255]:[...rgb,255],4*i)
    if(body&&!(x===62&&y===62))prob[i]=240
  }
  return {rgba,prob,width,height}
}

test('frame-derived colour rejects background bridges without fixing a paint hue',()=>{
  const masks=cut([scene(0),scene(1),scene(2)])
  for(const mask of masks){
    assert.equal(mask[62*144+62],1)
    assert.equal(mask[121*144+72],0)
    assert.equal(mask[121*144+56],1)
    assert.equal(mask[12],0)
  }
})
test('only an ordered nine-file set may start the worker pipeline',async()=>{
  await assert.rejects(restoreNine([]),/9장/)
  await assert.rejects(restoreNine(Array(17)),/9장/)
})
