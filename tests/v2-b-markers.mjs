import assert from 'node:assert/strict'
import { detect } from '../dist/v2/b/markers.js'
import { calibrate } from '../dist/v2/b/calibrate.js'
import { Matrix4, PerspectiveCamera, Vector3 } from '../dist/t.js'
import { mat, bits, side } from '../dist/v2/b/mat.js'

const width = 960, height = 1280, focal = 1060
function pixel(camera, x, y, z) {
  const p = new Vector3(x, y, z).project(camera)
  return [(1+p.x)*width/2, (1-p.y)*height/2]
}

// Intersect subpixel rays with Y=0. No detector or fitted geometry participates.
function frame(index) {
  const camera = new PerspectiveCamera(360/Math.PI*Math.atan(height/(2*focal)), width/height, 1, 10000)
  const elevation = (index === 8 ? 90 : index < 8 ? 20 : 45)*Math.PI/180
  const azimuth = (index > 8 ? index-9 : index)*Math.PI/4
  const r = 350*Math.cos(elevation)
  camera.position.set(r*Math.sin(azimuth), 350*Math.sin(elevation), r*Math.cos(azimuth))
  if (index === 8) camera.up.set(0,0,-1)
  camera.lookAt(0, index === 8 ? 0 : 65, 0)
  camera.updateMatrixWorld()
  const m = camera.matrixWorld.elements, eye = camera.position
  const rgba = new Uint8ClampedArray(width*height*4).fill(255)
  for (const tag of mat) {
    const grid = bits(tag.id)
    const corners = tag.corners.map(p => pixel(camera,p.x,0,p.z))
    const us = corners.map(p => p[0]), vs = corners.map(p => p[1])
    const u0 = Math.max(0,Math.floor(Math.min(...us))), u1 = Math.min(width,Math.ceil(Math.max(...us)))
    const v0 = Math.max(0,Math.floor(Math.min(...vs))), v1 = Math.min(height,Math.ceil(Math.max(...vs)))
    for (let v=v0; v<v1; ++v) for (let u=u0; u<u1; ++u) {
      let black = 0
      for (let a=.25; a<1; a+=.5) for (let b=.25; b<1; b+=.5) {
        const dx = (u+a-width/2)/focal, dy = (height/2-v-b)/focal
        const t = -eye.y/(m[1]*dx+m[5]*dy-m[9])
        const x = eye.x+t*(m[0]*dx+m[4]*dy-m[8])
        const z = eye.z+t*(m[2]*dx+m[6]*dy-m[10])
        const col = Math.floor((x-tag.x+side/2)*7/side)
        const row = Math.floor((z-tag.z+side/2)*7/side)
        if (grid[row]?.[col] === '0') ++black
      }
      const offset = 4*(v*width+u)
      rgba[offset] = rgba[offset+1] = rgba[offset+2] = Math.min(rgba[offset],255*(1-black/4))
    }
  }
  return {width, height, rgba, camera}
}

const cameras = [], observations = []
let worstCorner = 0, worstRMS = 0, worstProbe = 0
for (let i=0; i<17; ++i) {
  const {camera, rgba} = frame(i)
  const obs = detect({width, height, rgba})
  cameras.push(camera)
  observations.push(obs)
  assert.equal(obs.tags.length, mat.length, 'missing tags on unobstructed view '+i)
  assert.equal(obs.points.length, 4*mat.length)
  for (const {id, corners} of mat) {
    const tag = obs.tags.find(t => t.id === id)
    assert.ok(tag, 'tag '+id+' missing on view '+i)
    const points = obs.points.filter(p => p.id === id)
    for (const [k,{x,z}] of corners.entries()) {
      const {x:u, y:v} = tag.corners[k]
      assert.deepEqual(points[k], {id, x, z, u, v})
      const [a,b] = pixel(camera,x,0,z)
      const error = Math.hypot(a-u,b-v)
      assert.ok(error < .75, 'tag '+id+' corner '+k+' off by '+error+' px on view '+i)
      worstCorner = Math.max(worstCorner,error)
    }
  }
}

for (const count of [9,17]) {
  const fit = calibrate(observations.slice(0,count))
  assert.equal(fit.cameras.length,count)
  assert.ok(Math.abs(fit.focalRatio*height/focal-1) < .002)
  for (const [i,pose] of fit.cameras.entries()) {
    assert.ok(pose.rms < .5)
    worstRMS = Math.max(worstRMS,pose.rms)
    // Off-plane probes expose wrong pose or scale despite good mat reprojection.
    const clip = new Matrix4().fromArray(pose.matrix)
    for (const xyz of [[0,70,0], [20,145,-25], [-35,105,26]]) {
      const p = new Vector3(...xyz).applyMatrix4(clip)
      const [u,v] = pixel(cameras[i],...xyz)
      const error = Math.hypot((1+p.x)*width/2-u,(1-p.y)*height/2-v)
      assert.ok(error < 1.5, 'off-plane error '+error+' px on view '+i)
      worstProbe = Math.max(worstProbe,error)
    }
  }
}

const blank = detect({width:128, height:128, rgba:new Uint8ClampedArray(128*128*4).fill(255)})
assert.deepEqual(blank.points,[])
assert.deepEqual(blank.tags,[])
console.log('1-B synthetic mat, 17 × 16 tags, 9/17 calibration, worst px',
  {corner:worstCorner.toFixed(3),rms:worstRMS.toFixed(3),probe:worstProbe.toFixed(3)})
