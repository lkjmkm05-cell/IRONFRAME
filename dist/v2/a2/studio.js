import * as T from '../../t.js'
import {resolution as n, cameraAt, viewProjection} from '../validation/cameras.js'
import {silhouette} from '../validation/metrics.js'
import {createRobot} from '../robot.js'

export const finish = {metalness:0.14, roughness:0.54, side:T.DoubleSide}

// Geometry is the original fixture. Make separate paint-only materials to
// simulate evenly lit source photographs, without baking highlights twice.
function reference() {
  const robot = createRobot()
  const paints = new Map(), parts = []
  robot.traverse(part => {
    if (!part.isMesh) return
    if (!paints.has(part.material)) {
      const color = part.material.color.clone()
      color.offsetHSL(0, .18, 0)
      paints.set(part.material, {
        flat:new T.MeshBasicMaterial({color, side:T.DoubleSide}),
        lit:new T.MeshStandardMaterial({...finish, color})
      })
    }
    parts.push([part, paints.get(part.material)])
  })
  return {robot, paint:mode => { for (const [part,pair] of parts) part.material = pair[mode] }}
}

export function studio() {
  const canvas = new OffscreenCanvas(n,n)
  const context = canvas.getContext('webgl2', {alpha:true, antialias:false})
  if (!context) throw Error('Worker에서 WebGL 2를 사용할 수 없습니다.')
  const renderer = new T.WebGLRenderer({canvas, context, alpha:true, antialias:false})
  renderer.setClearColor(0, 0)
  const target = new T.WebGLRenderTarget(n,n)
  target.texture.colorSpace = T.SRGBColorSpace
  const scene = new T.Scene()
  const clay = new T.MeshStandardMaterial({...finish, color:0xe0e7ed})
  const key = new T.DirectionalLight(0xfff6dc, 2.5)
  const rim = new T.DirectionalLight(0x9edfff, 3.6)
  scene.add(new T.HemisphereLight(0xe2ecff, 0x7886a0, .85),key,rim)
  const {robot, paint} = reference()
  const readback = new Uint8Array(n*n*4)
  const encoder = new OffscreenCanvas(n,n)
  const ctx = encoder.getContext('2d')

  function render(model, camera, mono=false) {
    key.position.set(-4,6,4).applyQuaternion(camera.quaternion)
    rim.position.set(4,2,-4).applyQuaternion(camera.quaternion)
    scene.overrideMaterial = mono ? clay : null
    scene.add(model)
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.readRenderTargetPixels(target,0,0,n,n,readback)
    scene.remove(model)
    if (context.isContextLost()) throw Error('WebGL 컨텍스트가 손실되었습니다.')
    const rgba = new Uint8ClampedArray(n*n*4)
    for (let y=0; y<n; y++) {
      const src = (n-y-1)*n*4
      rgba.set(readback.subarray(src,src+n*4),y*n*4)
    }
    return {rgba,mask:silhouette(rgba,n,n)}
  }

  function photograph(pose) {
    const camera = cameraAt(pose)
    paint('flat')
    const pixels = render(robot, camera)
    paint('lit')
    return {...pixels, width:n, height:n, matrix:viewProjection(camera),
      eye:camera.position.toArray(), confidence:1, pose}
  }

  async function encode(rgba, type='image/png') {
    ctx.putImageData(new ImageData(rgba,n,n),0,0)
    return encoder.convertToBlob({type, quality:.95})
  }

  function dispose() {
    clay.dispose()
    target.dispose()
    renderer.dispose()
  }
  return {photograph, render, encode, dispose, robot}
}
