import assert from 'node:assert/strict'
import {fit, classify} from '../dist/v2/artic/fit.js'

// A synthetic upright solid with a boot, ankle cuff, calf, knee and thigh
// on each side and free space between each hanging arm and the waist.
function figure(limbs = true) {
  const xyz = []
  function box(x, lo, hi, width, depth, z = 0) {
    const corner = i => [x+(i&1 ? 1 : -1)*width/2, i&2 ? hi : lo, z+(i&4 ? 1 : -1)*depth/2]
    for (const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]]) {
      for (const i of [a,b,c,a,c,d]) xyz.push(...corner(i))
    }
  }
  box(0,74,85,44,22)
  box(0,85,97,26,16)
  box(0,97,119,50,26)
  box(0,119,134,94,27)
  box(0,134,138,15,15)
  box(0,138,160,24,22,3)
  if (limbs) for (const side of [-1,1]) {
    const x = 12*side, arm = 36*side
    box(x,0,10,14,25,5)
    box(x,10,15,8,10)
    box(x,15,39,16,16)
    box(x,39,45,8,8)
    box(x,45,74,14,14)
    box(arm,74,86,11,12)
    box(arm,86,89,8,8)
    box(arm,89,104,14,14)
    box(arm,104,119,10,10)
  }
  const packed = new Float32Array(xyz.length/9*24)
  packed.set(xyz)
  return packed
}

const mesh = figure(), original = mesh.slice()
const {rig,labels} = fit(mesh)
assert.deepEqual(mesh, original)
assert.equal(rig.height,160)
assert.equal(rig.ground,0)
assert.equal(labels.length,mesh.length/24)
assert.deepEqual(classify(mesh, rig),labels)
assert(labels.every(i => i < rig.keys.length))
assert(rig.pins.head[1] > rig.pins.chest[1])
for (const s of ['L','R']) {
  const pin = name => rig.pins[name+s]
  assert(pin('arm')[1] > pin('fore')[1] && pin('fore')[1] > pin('hand')[1])
  assert(pin('thigh')[1] > pin('shin')[1] && pin('shin')[1] > pin('foot')[1])
  assert(pin('shin')[1] >= 39 && pin('shin')[1] <= 45)
  assert(pin('foot')[1] >= 10 && pin('foot')[1] <= 15)
  assert.equal(pin('shin')[0],s === 'L' ? 12 : -12)
  for (const k of ['hand','fore','thigh','shin','foot']) assert(labels.includes(rig.keys.indexOf(k+s)))
}

// Random-looking but deterministic UVs must have no effect on any decision.
const xyzSize = mesh.length/24*9
const uvChanged = mesh.slice()
for (let i = 2*xyzSize; i < mesh.length; i++) uvChanged[i] = (i*71%101)/101
assert.deepEqual(fit(uvChanged), {rig,labels})

for (const [scale,offset] of [[1,[15,-42,7]],[.125,[0,0,0]],[2.5,[-53,92,-36]],[.0039,[-.23,.14,.25]]]) {
  const moved = mesh.slice()
  for (let i=0; i<xyzSize; i++) moved[i] = mesh[i]*scale + offset[i%3]
  const next = fit(moved)
  // At non-binary scales the shared faces exactly on the elbow plane
  // can change sides by floating-point rounding. No other labels may move.
  next.labels.forEach((id,i) => {
    if (id === labels[i]) return
    const names = [rig.keys[id],rig.keys[labels[i]]].sort()
    const side = names[0].at(-1)
    assert.deepEqual(names, ['arm'+side,'fore'+side])
    for (const j of [1,4,7]) assert.equal(mesh[9*i+j],rig.pins['fore'+side][1])
  })
  assert(Math.abs(next.rig.ground-offset[1]) < 1e-6)
  assert(Math.abs(next.rig.height/scale-rig.height) < 1e-4)
  assert(Math.abs(next.rig.stride-rig.stride) < 1e-6)
  for (const [key,point] of Object.entries(rig.pins)) {
    point.forEach((v,i) => assert(Math.abs((next.rig.pins[key][i]-offset[i])/scale-v) < 1e-4,key))
  }
}

for (const invalid of [figure(false), new Float32Array(24), mesh.slice(1), mesh.slice().fill(NaN,0,1)]) {
  assert.throws(() => fit(invalid), /촬영/)
}
