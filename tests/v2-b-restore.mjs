import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from '../dist/t.js'
import { restore } from '../dist/v2/b/restore.js'
import { viewProjection } from '../dist/v2/validation/cameras.js'

// Independent perspective ray/box masks, displaced from the mat centre.
// Deliberately extend below the floor to check the y=0 clipping plane.
const box = new T.Box3(new T.Vector3(-20,-8,-7), new T.Vector3(40,112,39))
function photo(yaw, angle) {
  const width=128, height=160
  const camera = new T.PerspectiveCamera(40,width/height,1,10000)
  const r = 350*Math.cos(angle)
  camera.position.set(r*Math.sin(yaw),60+350*Math.sin(angle),r*Math.cos(yaw))
  if (angle===Math.PI/2) camera.up.set(0,0,-1)
  camera.lookAt(0,60,0)
  camera.updateMatrixWorld()
  const ray = new T.Ray(camera.position)
  const mask = new Uint8Array(width*height), rgba = new Uint8ClampedArray(4*width*height)
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    ray.direction.set((x*2+1)/width-1, 1-(y*2+1)/height, 0).unproject(camera).sub(camera.position).normalize()
    const i = y*width+x
    if (ray.intersectsBox(box)) {
      mask[i]=1
      rgba.set([157,97,53,255],4*i)
    }
  }
  return {width,height,mask,rgba,eye:camera.position.toArray(),matrix:viewProjection(camera),confidence:.94}
}
const ring = angle => Array.from({length:8}, (_,i) => photo(i*Math.PI/4,angle))
const views = [...ring(.17), photo(0,Math.PI/2), ...ring(.72)]
const nine = views.slice(0,9)

test('calibrated 9/17 view reconstructions share millimetre bounds, floor, texture and triangle budget', () => {
  const source = views[0].matrix.slice()
  const values=[]
  const size = 120 // enough raw triangles to exercise simplification
  const a = restore(nine,{size,progress:t=>values.push(t)})
  const b = restore(views,{size,bounds:a.bounds})
  assert.deepEqual(a.bounds,b.bounds)
  assert.deepEqual(source,views[0].matrix)
  assert.equal(values[0],0)
  assert.equal(values.at(-1),1)
  assert.ok(values.every((v,i)=>i===0 || v>=values[i-1]))
  for (const {model,height,triangles,unknown,warnings} of [a,b]) {
    const {geometry,material}=model
    const {min,max}=geometry.boundingBox
    assert.ok(min.y>=0 && min.y<.5)
    assert.ok(Math.abs(height-112)<3)
    // Tilted perspective silhouettes expand the hull at the unseen edges.
    // Bound the excess by about three photo pixels (at a 350 mm range).
    for (const key of ['x','z']) {
      assert.ok(Math.abs(min[key]-box.min[key])<5)
      assert.ok(Math.abs(max[key]-box.max[key])<5)
    }
    assert.equal(triangles,49500)
    assert.equal(geometry.attributes.position.count,3*triangles)
    assert.ok(geometry.attributes.uv.array.every(Number.isFinite))
    assert.ok(material.isMeshBasicMaterial)
    assert.equal(material.map.colorSpace,T.SRGBColorSpace)
    assert.ok(material.map.image.data.includes(157))
    assert.ok(unknown>0 && unknown<.2) // underside is never observed
    assert.ok(warnings.every(text=>/[가-힣]/.test(text)))
  }
})

test('missing, empty, cropped and mismatched masks fail explicitly, without substitution', () => {
  assert.throws(()=>restore(views.slice(1)),/9장 또는 17장/)
  const replace = patch => restore([{...nine[0],...patch}, ...nine.slice(1)], {size:32})
  const mask = new Uint8Array(nine[0].mask.length)
  assert.throws(()=>replace({mask}),/누끼.*1번.*비어/)
  mask[0]=1
  assert.throws(()=>replace({mask}),/누끼.*1번.*가장자리/)
  assert.throws(()=>replace({mask:mask.subarray(1)}),/누끼.*이진/)
  assert.throws(()=>replace({eye:null}),/정렬.*1번/)
  assert.throws(()=>replace({rgba:null}),/1번.*색상/)
  assert.throws(()=>replace({confidence:0}),/정렬.*1번/)
})

test('contradictory masks and a clipped reconstruction cube cause explicit diagnostics', () => {
  const mask = new Uint8Array(nine[0].mask.length)
  mask[2*nine[0].width+2]=1
  assert.throws(()=>restore([{...nine[0],mask},...nine.slice(1)],{size:32}),/정렬·누끼/)
  assert.throws(()=>restore(nine,{bounds:{center:[10,50,15],extent:10},size:32}),/정렬.*잘립/)
})
