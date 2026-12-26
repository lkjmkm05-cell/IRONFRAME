import assert from 'node:assert/strict'
import * as T from '../dist/t.js'
import {createRobot} from '../dist/v2/robot.js'

const robot = createRobot()
assert(robot.isGroup)
const bounds = new T.Box3().setFromObject(robot, true)
const limit = new T.Box3(new T.Vector3(-1.14, -1.14, -1.14), new T.Vector3(1.14, 1.14, 1.14))
assert(limit.containsBox(bounds))
assert(Math.abs(bounds.min.y + 1) < 1e-5 && Math.abs(bounds.max.y - 1) < 1e-5)

const n = new T.Vector3()
robot.traverse(part => {
  if (part.isGroup) return
  assert(part.isMesh, part.name)
  const {position, normal} = part.geometry.attributes
  assert(position.count > 0 && position.array.every(Number.isFinite), part.name)
  assert.equal(normal.count, position.count)
  for (let i = 0; i < normal.count; i++) {
    assert(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < 1e-5, part.name)
  }
})

// Test the geometry itself, independently of the reconstruction renderer.
const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1))
function front(x, y) {
  ray.ray.origin.set(x, y, 2)
  return ray.intersectObject(robot, true)[0]
}
const inside = front(.024, .47), rim = front(.18, .47)
assert(inside && rim && rim.point.z - inside.point.z > .2, 'deep chest recess')
for (const sign of [-1, 1]) {
  for (const y of [.52, .831]) {
    const vane = front(sign * .85, y)
    assert(vane, 'both wing vanes are visible')
    const box = new T.Box3().setFromObject(vane.object, true)
    assert(Math.abs(box.max.z - box.min.z - .04) < 1e-5, 'thin vane')
  }
  assert(!front(sign * .85, .673), 'open space between vanes')
  assert(!front(sign * .33, .25), 'arm clears torso')
}
assert(!front(0, -.45), 'space between legs')
assert(front(.8, -.45) && !front(-.8, -.45), 'weapon only on the +X side')
assert(!front(.8, -.39) && !front(.8, -.51), 'narrow barrel')
console.log('Synthetic robot bounds, normals, recessed intake, separated vanes and asymmetric weapon passed')
