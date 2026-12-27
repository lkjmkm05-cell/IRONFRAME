// A still comparison frame. Uses V64's stage dimensions in CSS pixels, not
// device pixels. This does not load game.js, advance the game, or measure FPS.
import * as T from '../../t.js'

const width = 844, height = 390, rigHeight = 1168

// game.js loop/draw: the world is perspective, but solid-view.js uses a
// separate orthographic camera anchored to the projected player's feet.
export function battleLayout() {
  const world = new T.PerspectiveCamera(38, width / height, .1, 160)
  world.position.set(0, 19, Math.max(19, 13 / world.aspect))
  world.lookAt(0, 1.35, 0)
  world.updateMatrixWorld()
  const groundY = (1 - new T.Vector3().project(world).y) * height / 2
  const nominalHeight = height * 5.8 / (world.position.length() * .69) * .91 // MOD
  const k = rigHeight / nominalHeight
  const actor = new T.OrthographicCamera(-width*k/2, width*k/2, groundY*k, (groundY-height)*k, 1, 8000)
  actor.position.z = 4000
  actor.updateMatrixWorld()
  return { world, actor, width, height, nominalHeight, groundY }
}

// Share the larger (or known physical) height for the two meshes in one
// comparison. Otherwise a missing wing tip could make the smaller kit grow.
export function battleActor(model, yaw = 0, referenceHeight) {
  const copy = model.clone()
  const bounds = new T.Box3().setFromObject(copy, true)
  const size = bounds.max.y - bounds.min.y
  const scaleHeight = referenceHeight ?? size
  if (!(size > 0 && scaleHeight > 0) || ![size, scaleHeight, yaw].every(Number.isFinite)) {
    throw new Error('전투 크기를 계산할 수 없습니다. 복원 메시의 높이와 시점을 확인하세요.')
  }
  const center = bounds.getCenter(new T.Vector3())
  copy.position.sub(center.setY(bounds.min.y))
  const pivot = new T.Group()
  pivot.scale.setScalar(rigHeight / scaleHeight)
  pivot.rotation.set(.41, yaw, 0, 'XYZ')
  pivot.add(copy)
  return pivot
}

function lights(scene, sky, ground, intensity, sources) {
  scene.add(new T.HemisphereLight(sky, ground, intensity))
  for (const [x, y, z, color, power] of sources) {
    const light = new T.DirectionalLight(color, power)
    light.position.set(x, y, z)
    scene.add(light)
  }
}

// Same floor, fog, lighting and spawn radius as game.js. Fix the tower
// heights and enemy positions so both images have the same background.
function arena() {
  const scene = new T.Scene()
  scene.background = new T.Color(0x182733)
  scene.fog = new T.FogExp2(0x374f60, .033)
  lights(scene, 0xdff6ff, 0x83889a, 1.65, [[4,7,3,0xffebda,2.2], [-3,4,-3,0x9fe5ff,3]])
  const box = new T.BoxGeometry(), materials = new Map()
  const dark = 0x222e3b, steel = 0x465566, ice = 0x80faff, red = 0xff4230
  function part(parent, x, y, z, w, h, d, color, geometry = box) {
    if (!materials.has(color)) {
      materials.set(color, color === ice || color === red
        ? new T.MeshBasicMaterial({color})
        : new T.MeshStandardMaterial({color, metalness: .31, roughness: .57}))
    }
    const mesh = new T.Mesh(geometry, materials.get(color))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    parent.add(mesh)
    return mesh
  }
  scene.add(new T.GridHelper(80, 40, 0x729aaa, 0x476475))
  part(scene, 0,-.22,0, 85,.4,85, 0x253540)
  for (let j = 0; j < 48; j++) {
    const wall = new T.Group()
    scene.add(wall)
    wall.rotation.y = j * Math.PI / 24
    const h = 3 + (j * 11) % 14
    part(wall, 0,h/2,-32, 4,h,4, dark)
    part(wall, 0,1,-29.9, 3.7,.08,.12, ice)
    part(wall, 0,.25,-24, 3.1,.5,.3, steel)
  }
  const outline = new T.Shape()
  outline.moveTo(-.5, -.32)
  for (const [x,y] of [[-.32,-.5],[.32,-.5],[.5,-.32],[.5,.32],[.32,.5],[-.32,.5],[-.5,.32]]) {
    outline.lineTo(x,y)
  }
  outline.closePath()
  const plate = new T.ExtrudeGeometry(outline, {depth:.88, bevelThickness:.06, bevelSize:.045, bevelSegments:1}).center()
  for (const angle of [-2.5, -.65, 2.9]) {
    const foe = new T.Group()
    scene.add(foe)
    foe.position.set(13 * Math.cos(angle), 2, 13 * Math.sin(angle))
    foe.lookAt(0, 2, 0)
    part(foe, 0,0,0, 1.8,1.12,1.26, dark, plate)
    part(foe, 0,0,.7, 1,.28,.2, red)
    for (const sign of [-1, 1]) {
      part(foe, sign*1.1,0,0, .51,1.6,1, 0xb33027, plate).rotation.z = -sign*.42
      part(foe, sign*.6,-.6,.36, .23,.23,1.2, steel)
    }
  }
  return scene
}

// style.css @media(max-height:560px). Draw only 2D HUD cues on the readback.
function hud(pixels) {
  const ctx = new OffscreenCanvas(width, height).getContext('2d')
  ctx.putImageData(new ImageData(pixels, width, height), 0, 0)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 13px sans-serif'
  function panel(x, y, w, h, radius, fill, border) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, radius)
    ctx.fillStyle = fill
    ctx.fill()
    if (border) {
      ctx.strokeStyle = border
      ctx.stroke()
    }
  }
  panel(16, 32, 210, 8, 4, '#bafb59')
  panel(16, 270, 104, 104, 52, '#101818a0', '#ffffff77')
  panel(46, 300, 44, 44, 22, '#c9ebea99')
  function button(x, y, w, h, text, accent = false) {
    panel(x, y, w, h, 17, '#0a111bdd', accent ? '#77cfcf' : '#ffffff44')
    ctx.fillStyle = accent ? '#abffff' : '#f4fbff'
    ctx.fillText(text, x + w / 2, y + h / 2)
  }
  button(752, 16, 76, 40, '격납고')
  const labels = ['후진', '방어', '점프', '주먹', '발차기', '참격']
  labels.forEach((text, i) => button(652 + i%3*60, 230 + Math.floor(i/3)*51, 56, 47, text))
  button(652, 332, 176, 42, '부스트', true)
  ctx.fillStyle = '#f4fbff'
  ctx.fillText('V64  ·  전투 크기 미리보기', width / 2, 36)
  return ctx.getImageData(0, 0, width, height).data
}

/** Render in a worker with an existing WebGLRenderer. Return top-left RGBA8. */
export function renderBattle(renderer, model, yaw = 0, referenceHeight) {
  const layout = battleLayout()
  const pivot = battleActor(model, yaw, referenceHeight)
  const stage = arena(), foreground = new T.Scene()
  lights(foreground, 0xeef7ff, 0x8a92a9, 1.74, [[-4,7,6,0xfff5df,2.05], [6,4,-4,0xb9defe,1.95]])
  const shadow = new T.Mesh(new T.CircleGeometry(1, 48),
    new T.MeshBasicMaterial({color: 0, opacity: .2, transparent: true, depthWrite: false}))
  shadow.position.z = -2000
  shadow.scale.set(440 * .55, rigHeight * .066, 1)
  foreground.add(shadow, pivot)
  // As in the game, antialias narrow edges. Offscreen targets need their
  // own multisampling even when the shared renderer has antialias enabled.
  const samples = Math.min(4, renderer.capabilities?.maxSamples || 0)
  const target = new T.WebGLRenderTarget(width, height, {samples})
  target.texture.colorSpace = T.SRGBColorSpace
  const previous = renderer.getRenderTarget(), autoClear = renderer.autoClear
  const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel()
  const raw = new Uint8Array(width * height * 4)
  try {
    renderer.setRenderTarget(target)
    renderer.autoClear = true
    renderer.render(stage, layout.world)
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(foreground, layout.actor)
    renderer.readRenderTargetPixels(target, 0, 0, width, height, raw)
  } finally {
    renderer.autoClear = autoClear
    renderer.setRenderTarget(previous, face, mip)
    target.dispose()
    // Do not dispose the caller's shared mesh geometry or materials.
    foreground.remove(pivot)
    const owned = new Set()
    for (const scene of [stage, foreground]) scene.traverse(o => {
      if (o.geometry) owned.add(o.geometry)
      if (o.material) owned.add(o.material)
    })
    for (const resource of owned) resource.dispose()
  }
  const pixels = new Uint8ClampedArray(raw.length), stride = width * 4
  for (let y = 0; y < height; y++) {
    pixels.set(raw.subarray(y * stride, (y+1) * stride), (height-1-y) * stride)
  }
  return { rgba: hud(pixels), width, height, nominalHeight: layout.nominalHeight }
}
