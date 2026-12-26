import {PerspectiveCamera, Matrix4, MathUtils} from '../../t.js'

export const resolution = 768
export const grid = {size: 192, extent: 1.20}

const ring = (elevation, offset) => Array.from({length: 8}, (_, i) => ({
  yaw: i * 45 + offset, elevation
}))

export const inputs = [...ring(0, 0), {yaw: 0, elevation: 90}]
export const holdouts = [...ring(0, 22.5), ...ring(35, 22.5)]

// +Y up, front camera on +Z. The overhead image has -Z at the top.
export function cameraAt({yaw, elevation}) {
  const camera = new PerspectiveCamera(29.5, 1, 0.5, 12)
  const az = MathUtils.degToRad(yaw), el = MathUtils.degToRad(elevation)
  const r = 6 * Math.cos(el)
  camera.position.set(r * Math.sin(az), 6 * Math.sin(el), r * Math.cos(az))
  if (elevation === 90) camera.up.set(0, 0, -1)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  return camera
}

export function viewProjection(camera) {
  const clip = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  return new Float64Array(clip.elements)
}
