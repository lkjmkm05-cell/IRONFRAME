import * as T from '../../t.js'
import {createRobot} from '../robot.js'
import {carve} from '../reconstruction/visual-hull.js'
import {surfaceNets} from '../reconstruction/surface-nets.js'
import {inputs, holdouts, resolution, grid, cameraAt, viewProjection} from '../validation/cameras.js'
import {compareMasks} from '../validation/metrics.js'
import {studio} from '../validation/studio.js'

function reconstruct(views) {
  let last = -1
  const field = carve(views, {...grid, progress(fraction) {
    const value = Math.floor(100*fraction)
    if (value > last) postMessage({stage:'hull', value})
    last = value
  }})
  postMessage({stage:'mesh'})
  const {positions, indices} = surfaceNets(field, grid)
  if (!indices.length) throw Error('복원한 표면이 비어 있습니다.')
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setIndex(new T.BufferAttribute(indices, 1))
  geometry.computeVertexNormals()
  return new T.Mesh(geometry)
}

async function build() {
  const {render, png, dispose} = studio()
  try {
    const source = createRobot()
    const views = inputs.map((pose, i) => {
      const camera = cameraAt(pose)
      const {mask} = render(source, camera)
      postMessage({stage:'input', value:i+1})
      return {width:resolution, height:resolution, mask, confidence:1, matrix:viewProjection(camera)}
    })
    // Only nine binary masks and projection matrices cross this boundary.
    const hull = reconstruct(views)
    postMessage({stage:'model', triangles:hull.geometry.index.count / 3})
    for (const pose of holdouts) {
      const camera = cameraAt(pose)
      const a = render(source, camera)
      const b = render(hull, camera)
      const {diff, ...metrics} = compareMasks(a.mask, b.mask)
      const images = [await png(a.rgba), await png(b.rgba), await png(diff)]
      postMessage({stage:'result', pose, metrics, images})
    }
  } finally {
    dispose()
  }
  postMessage({stage:'done'})
}

self.onmessage = () => build().catch(error => {
  postMessage({stage:'failure', message:error.message})
  console.error(error)
})
