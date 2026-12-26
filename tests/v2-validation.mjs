import assert from 'node:assert/strict'
import {Vector3} from '../dist/t.js'
import {inputs, holdouts, cameraAt, viewProjection} from '../dist/v2/validation/cameras.js'
import {silhouette, compareMasks} from '../dist/v2/validation/metrics.js'

assert.equal(inputs.length, 9)
assert.equal(holdouts.length, 16)
assert.equal(inputs[8].elevation, 90)
assert.deepEqual(inputs.slice(0,8).map(x=>x.yaw), [0,45,90,135,180,225,270,315])
assert.deepEqual([...new Set(holdouts.map(x=>x.elevation))], [0,35])
assert(holdouts.every(x=>x.yaw%45===22.5))
const cameras = [...inputs, ...holdouts].map(cameraAt)
assert.equal(new Set(cameras.map(c=>c.position.toArray().join(','))).size, 25)
for (const camera of cameras) {
  const p = new Vector3(.5,.2,-.4)
  const q = p.clone().project(camera)
  const m = viewProjection(camera)
  const row = i => m[i]*p.x + m[4+i]*p.y + m[8+i]*p.z + m[12+i]
  assert(Math.abs(row(0)/row(3)-q.x) < 1e-10)
  assert(Math.abs(row(1)/row(3)-q.y) < 1e-10)
  assert(Math.abs(new Vector3().project(camera).x) < 1e-10)
}
assert(new Vector3(0,0,-1).project(cameras[8]).y>0)
const rgba = new Uint8Array(36)
assert.throws(()=>silhouette(rgba,3,3))
rgba[19] = 255
assert.deepEqual([...silhouette(rgba,3,3)], [0,0,0,0,1,0,0,0,0])
rgba[35] = 255
assert.throws(()=>silhouette(rgba,3,3))
const {shared, excess, missing, iou, diff} = compareMasks([1,1,0,0], [1,0,1,0])
assert.deepEqual([shared,excess,missing,iou], [1,1,1,1/3])
assert.deepEqual([...diff.slice(4,12)], [43,224,222,255,255,125,79,255])
assert.equal(compareMasks([1,0], [0,1]).iou,0)
assert.equal(compareMasks([1], [1]).iou,1)
assert.throws(()=>compareMasks([0],[0]))
assert.throws(()=>compareMasks([1],[0]))
assert.throws(()=>compareMasks([1],[1,0]))
