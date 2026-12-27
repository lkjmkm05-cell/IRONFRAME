import assert from 'node:assert/strict'
import {photo} from '../dist/scan.js'
import {colorCut,diagnose,removeInkDust} from '../dist/v2/b/mask.js'
import {stroke} from '../dist/recovery.js'

const width=120, height=96
function fixture(alpha=255) {
  const rgba=new Uint8ClampedArray(width*height*4)
  for (let i=0; i<width*height; i++) {
    const v=(i<width*65?150:220)+i%9
    rgba.set([v,v+1,v+2,alpha],4*i)
  }
  return {rgba,width,height}
}
function fill({rgba},x,y,w,h,color) {
  for (let j=y; j<y+h; j++) {
    for (let i=x; i<x+w; i++) rgba.set(color,4*(j*width+i))
  }
}

// Compare with the unmodified browser scan at the same working resolution.
function legacyCut(image,t) {
  const oldDocument=globalThis.document, oldImageData=globalThis.ImageData
  try {
    const context={drawImage(){},getImageData:()=>({data:image.rgba}),putImageData(){}}
    globalThis.document={createElement:()=>({getContext:()=>context})}
    globalThis.ImageData=class {constructor(data){this.data=data}}
    const p=photo(image,0)
    p.cut(t)
    return p.mask
  } finally {
    if (oldDocument===undefined) delete globalThis.document
    else globalThis.document=oldDocument
    if (oldImageData===undefined) delete globalThis.ImageData
    else globalThis.ImageData=oldImageData
  }
}
for (const alpha of [0,255]) {
  const im=fixture(alpha)
  fill(im,36,15,48,60,[60,70,80,255])
  fill(im,56,17,8,13,[203,206,205,125])
  fill(im,45,37,1,10,[150,151,152,0])
  fill(im,90,60,2,2,[5,5,5,255])
  fill(im,10,50,10,10,[62,230,120,230])
  const original=im.rgba.slice()
  for (const t of [0,12,43,85,150,160]) {
    assert.deepEqual(colorCut(im,t),legacyCut(im,t))
  }
  assert.deepEqual(im.rgba,original)
}

const im=fixture()
fill(im,30,18,60,60,[64,74,84,255])
const mask=im.mask=colorCut(im)
const clean=diagnose(im)
assert.equal(clean.area,3600)
assert.deepEqual(clean.warnings,[])
assert.equal(clean.components,1)
assert.equal(clean.holes,0)
assert.equal(clean.touchesEdge,false)
const edit=stroke({mask,w:width,h:height,raw:{data:im.rgba}},1,0)
edit.move(45,54)
const undo=edit.finish()
const saved=mask.slice()
assert.equal(diagnose(im).holes,1)
assert.deepEqual(mask,saved)
undo()
assert.equal(diagnose(im).area,3600)

fill(im,30,18,60,60,[255,255,255,255])
assert.equal(diagnose(im).highlightCount,0)
fill(im,30,18,60,60,[64,74,84,255])
fill(im,46,46,3,3,[255,255,253,255])
const glare=diagnose(im)
assert.equal(glare.reflectionWarnings.length,1)
assert.equal(glare.maskWarnings.length,0)
assert.equal(glare.highlightCount,9)
assert.equal(glare.highlights[47*width+47],1)

mask[0]=1
assert(diagnose(im).touchesEdge)
assert(diagnose(im).maskWarnings.length>0)
mask.fill(0)
assert.equal(diagnose(im).highlightCount,0)
assert(diagnose(im).maskWarnings.length>0)
for (let i=0; i<8; i++) mask[width*10+10+3*i]=1
assert.equal(diagnose(im).components,8)
mask.fill(1)
assert(diagnose(im).maskWarnings.length>0)
assert.throws(()=>colorCut(im,161))
assert.throws(()=>colorCut({...im,width:0}))
assert.throws(()=>diagnose({...im,mask:new Uint8Array(2)}))
assert.throws(()=>diagnose({...im,mask:mask.slice().fill(255)}))

const dust=new Uint8Array(200)
dust[10]=dust[11]=dust[25]=1
const before=dust.slice()
before[12]=1
removeInkDust(dust,20,before)
assert.equal(dust[10]+dust[11],0)
assert.equal(dust[25],1)
