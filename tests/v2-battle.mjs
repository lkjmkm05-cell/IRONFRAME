import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../dist/t.js'
import { battleLayout, battleActor, renderBattle } from '../dist/v2/b/battle.js'

function near(a, b) {
  assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`)
}

test('V64 combat projection anchors both cameras to the same ground pixel', () => {
  const {width, height, nominalHeight, groundY, world, actor} = battleLayout()
  assert.deepEqual([width, height], [844, 390])
  near(nominalHeight, 111.0238551)
  near(groundY, 215.860396)
  for (const camera of [world, actor]) {
    const projected = new T.Vector3().project(camera)
    near(projected.x, 0)
    near((1 - projected.y) * height / 2, groundY)
  }
  near((1 - new T.Vector3(0,1168,0).project(actor).y) * height / 2, groundY - nominalHeight)
})

test('yaw precedes tilt, both reconstructions use the supplied scale and keep their source transforms', () => {
  const parent = new T.Group()
  for (const h of [8, 10]) {
    const model = new T.Mesh(new T.BoxGeometry(2, h, 4))
    model.position.set(1, 2, 3)
    parent.add(model)
    const root = battleActor(model, Math.PI / 2, 10)
    root.updateMatrixWorld(true)
    const copy = root.children[0]
    const foot = copy.localToWorld(new T.Vector3(0, -h/2, 0))
    const crown = copy.localToWorld(new T.Vector3(0, h/2, 0))
    const nose = copy.localToWorld(new T.Vector3(0, -h/2, 2))
    near(foot.length(), 0)
    near(crown.y, 1168 * h / 10 * Math.cos(.41))
    near(crown.z, 1168 * h / 10 * Math.sin(.41))
    near(nose.x, 1168 * 2 / 10)
    assert.equal(model.parent, parent)
    assert.deepEqual(model.position.toArray(), [1, 2, 3])
    near(battleActor(model).scale.y, 1168/h)
  }
})

test('invalid meshes and scales cannot be substituted with a demo model', () => {
  assert.throws(() => battleActor(new T.Group()), /복원 메시/)
  assert.throws(() => battleActor(new T.Mesh(new T.BoxGeometry()), 0, 0), /복원 메시/)
})

test('failure during the second pass restores the shared target and preserves input resources', () => {
  let disposed = false
  const model = new T.Mesh(new T.BoxGeometry())
  for (const asset of [model.geometry, model.material]) {
    asset.addEventListener('dispose', () => { disposed = true })
  }
  const previous = {}
  const renderer = {
    autoClear: false, target: previous,
    getRenderTarget() { return this.target },
    getActiveCubeFace() { return 2 },
    getActiveMipmapLevel() { return 3 },
    setRenderTarget(...args) { this.target = args[0]; this.args = args },
    clearDepth() {},
    render(scene, camera) {
      assert.equal(this.autoClear, !!camera.isPerspectiveCamera)
      if (camera.isOrthographicCamera) throw new Error('WebGL context lost')
    }
  }
  assert.throws(() => renderBattle(renderer, model), /WebGL context lost/)
  assert.deepEqual(renderer.args, [previous, 2, 3])
  assert.equal(renderer.autoClear, false)
  assert.equal(disposed, false)
})
