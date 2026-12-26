import assert from 'node:assert/strict'
import {Vector3} from '../dist/t.js'
import {inputs, cameraAt, viewProjection} from '../dist/v2/validation/cameras.js'
import {carve} from '../dist/v2/reconstruction/visual-hull.js'
import {surfaceNets} from '../dist/v2/reconstruction/surface-nets.js'

// Independent ray-sphere intersections catch transposed matrices, mirrored
// top views, and swapped grid axes across the full geometry pipeline.
const center = new Vector3(.28,.11,-.59)
const radius = .3, n = 192
const views = inputs.map(pose => {
  const camera = cameraAt(pose)
  const mask = new Uint8Array(n*n)
  const delta = center.clone().sub(camera.position)
  const dir = new Vector3()
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    dir.set((2*x+1)/n-1, 1-(2*y+1)/n, 0).unproject(camera).sub(camera.position).normalize()
    const along = dir.dot(delta)
    mask[y*n+x] = +(along>0 && delta.lengthSq()-along*along <= radius*radius)
  }
  return {width:n, height:n, mask, matrix:viewProjection(camera)}
})
const grid = {size:80, extent:1.2}
const {positions, indices} = surfaceNets(carve(views,grid),grid)
assert(indices.length > 0)
const p = new Vector3()
for (let i=0; i<positions.length; i+=3) {
  const distance = p.fromArray(positions,i).distanceTo(center)
  assert(distance > .28 && distance < .34, 'surface must approximate the displaced sphere')
}
