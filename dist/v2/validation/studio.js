import * as T from '../../t.js'
import {resolution as n} from './cameras.js'
import {silhouette} from './metrics.js'

// Geometry alone determines coverage. Both subjects use identical clay, no
// antialiasing, shadows, outlines, ground plane or image-space corrections.
export function studio() {
  const canvas = new OffscreenCanvas(n, n)
  const context = canvas.getContext('webgl2', {alpha:true, antialias:false})
  if (!context) throw Error('이 실험은 Worker에서 WebGL 2를 지원하는 브라우저가 필요합니다.')
  const renderer = new T.WebGLRenderer({canvas, context, alpha:true, antialias:false})
  renderer.setClearColor(0, 0)
  const target = new T.WebGLRenderTarget(n, n)
  target.texture.colorSpace = T.SRGBColorSpace
  const scene = new T.Scene()
  scene.overrideMaterial = new T.MeshStandardMaterial({
    color:0xe0e7ed, metalness:0.14, roughness:0.54, side:T.DoubleSide
  })
  const key = new T.DirectionalLight(0xfff6dc, 2.5)
  const rim = new T.DirectionalLight(0x9edfff, 3.6)
  scene.add(new T.HemisphereLight(0xe2ecff, 0x7886a0, 0.85), key, rim)
  const readback = new Uint8Array(n*n*4)
  const encoder = new OffscreenCanvas(n,n)
  const ctx = encoder.getContext('2d')

  function render(model, camera) {
    key.position.set(-4, 6, 4).applyQuaternion(camera.quaternion)
    rim.position.set(4, 2, -4).applyQuaternion(camera.quaternion)
    scene.add(model)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.readRenderTargetPixels(target, 0, 0, n, n, readback)
    scene.remove(model)
    if (context.isContextLost()) throw Error('WebGL 컨텍스트가 손실되었습니다. 다시 실행하세요.')
    // WebGL starts at the lower left. The masks, PNGs and hull all use top-left rows.
    const rgba = new Uint8ClampedArray(n*n*4)
    for (let y=0; y<n; y++) {
      const src = (n-y-1)*n*4
      rgba.set(readback.subarray(src, src+n*4), y*n*4)
    }
    return {rgba, mask:silhouette(rgba, n, n)}
  }

  function png(rgba) {
    ctx.putImageData(new ImageData(rgba, n, n), 0, 0)
    return encoder.convertToBlob({type:'image/png'})
  }

  function dispose() {
    scene.overrideMaterial.dispose()
    target.dispose()
    renderer.dispose()
  }
  return {render, png, dispose}
}
