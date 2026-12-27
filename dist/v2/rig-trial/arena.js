import * as T from '../../t.js'
import { battleLayout, renderBattle } from '../b/battle.js'

// Draw this pass immediately before the main pass on the same alpha renderer.
// Stage and HUD are static. Only the rectangle around the actor changes.
export function prepareArena(renderer, canvas) {
  const { width, height, actor: camera, groundY, nominalHeight } = battleLayout()
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const blank = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial())
  blank.visible = false
  try {
    const { rgba } = renderBattle(renderer, blank)
    ctx.putImageData(new ImageData(rgba, width, height), 0, 0)
  } finally {
    blank.geometry.dispose()
    blank.material.dispose()
  }

  const w = 320, h = 256, x = (width - w) / 2, y = Math.round(groundY) - 160
  const backdrop = new OffscreenCanvas(w, h)
  backdrop.getContext('2d').drawImage(canvas, x, y, w, h, 0, 0, w, h)
  const units = (camera.top - camera.bottom) / height * nominalHeight
  camera.setViewOffset(width, height, x, y, w, h)

  const scene = new T.Scene(), pivot = new T.Group(), base = new T.Group()
  scene.add(pivot, new T.HemisphereLight(0xeef7ff, 0x8a92a9, 1.74))
  pivot.add(base)
  for (const [dx, dy, dz, color, power] of [[-4,7,6,0xfff5df,2.05], [6,4,-4,0xb9defe,1.95]]) {
    const light = new T.DirectionalLight(color, power)
    light.position.set(dx, dy, dz)
    scene.add(light)
  }

  // Reuse materials, textures and buffers. Do not reparent the character,
  // recenter a changing bounding box or rescale a bent pose.
  const local = new T.Matrix4()
  let count
  function copyMesh(node) {
    if (!node.isMesh) return
    let copy = base.children[count++]
    if (!copy) {
      copy = new T.Mesh(node.geometry, node.material)
      copy.matrixAutoUpdate = false
      base.add(copy)
    }
    copy.visible = true
    copy.geometry = node.geometry
    copy.material = node.material
    copy.matrix.multiplyMatrices(local, node.matrixWorld)
    copy.matrixWorldNeedsUpdate = true
  }

  const viewport = new T.Vector4(), scissor = new T.Vector4(), clear = new T.Color()
  return function drawArena(actor, yaw, ground, bindHeight) {
    pivot.rotation.set(.41, -yaw, 0, 'XYZ')
    pivot.scale.setScalar(units / bindHeight)
    base.position.y = -ground
    actor.updateWorldMatrix(true, true)
    if (actor.parent) local.copy(actor.parent.matrixWorld).invert()
    else local.identity()
    count = 0
    actor.traverseVisible(copyMesh)
    for (let i = count; i < base.children.length; i++) base.children[i].visible = false

    const src = renderer.domElement, dpr = renderer.getPixelRatio()
    const sw = Math.min(w, src.width), sh = Math.min(h, src.height)
    const test = renderer.getScissorTest(), auto = renderer.autoClear
    const alpha = renderer.getClearAlpha(), target = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel()
    renderer.getViewport(viewport)
    renderer.getScissor(scissor)
    renderer.getClearColor(clear)
    try {
      renderer.setRenderTarget(null)
      renderer.setViewport(0, 0, sw / dpr, sh / dpr)
      renderer.setScissor(0, 0, sw / dpr, sh / dpr)
      renderer.setScissorTest(true)
      renderer.setClearColor(0, 0)
      renderer.autoClear = true
      renderer.render(scene, camera)
      ctx.drawImage(backdrop, x, y)
      ctx.drawImage(src, 0, src.height - sh, sw, sh, x, y, w, h)
    } finally {
      renderer.setClearColor(clear, alpha)
      renderer.autoClear = auto
      renderer.setViewport(viewport)
      renderer.setScissor(scissor)
      renderer.setScissorTest(test)
      if (target) renderer.setRenderTarget(target, face, mip)
    }
  }
}
