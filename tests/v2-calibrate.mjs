import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3,Matrix4} from '../dist/t.js'
import {calibrate} from '../dist/v2/b/calibrate.js'

let seed=37
function jitter() {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return seed/4294967296-.5
}
const markers=[]
for (const x of [-79,-39.5,0,39.5,79]) for (const z of [-79,-39.5,0,39.5,79]) {
  if (Math.abs(x)===79 || Math.abs(z)===79) markers.push([x,z])
}
const ratio=.805
function capture(yaw,elevation,roll=0,noise=0) {
  const horizontal=roll===90
  const width=horizontal?1600:960, height=horizontal?1200:1280
  const f=ratio*Math.max(width,height)
  const cam=new PerspectiveCamera(360/Math.PI*Math.atan(height/(2*f)),width/height,1,10000)
  const az=yaw*Math.PI/180, el=elevation*Math.PI/180
  cam.position.set(450*Math.cos(el)*Math.sin(az),450*Math.sin(el),450*Math.cos(el)*Math.cos(az))
  if (elevation===90) cam.up.set(0,0,-1)
  cam.lookAt(5,70,-7)
  cam.rotateZ(roll*Math.PI/180)
  cam.updateMatrixWorld()
  const points=markers.flatMap(([cx,cz],id)=>[[-14,-14],[14,-14],[14,14],[-14,14]].map(([a,b])=>{
    const x=cx+a,z=cz+b
    const p=new Vector3(x,0,z).project(cam)
    return {x,z,u:(1+p.x)*width/2+noise*jitter(),v:(1-p.y)*height/2+noise*jitter(),id}
  }))
  return {width,height,points,cam}
}
function series(noise) {
  return Array.from({length:17},(_,i)=>capture((i>8?i-9:i)*45,i===8?90:i<8?20:44,[0,90,-3,4][i%4],noise))
}
const exact=series(0)
for (const images of [exact.slice(0,9),exact]) {
  const {cameras,focalRatio}=calibrate(images)
  assert(Math.abs(focalRatio-ratio)<1e-9)
  cameras.forEach((c,i)=>{
    assert(c.rms<1e-7)
    assert(c.inliers===64 && c.rejectedIds.length===0 && c.warnings.length===0)
    assert(images[i].cam.position.distanceTo(new Vector3(...c.eye))<1e-6)
    const vm=new Matrix4().fromArray(c.worldInverse)
    assert(vm.elements.every((v,j)=>Math.abs(v-images[i].cam.matrixWorldInverse.elements[j])<1e-7))
    const p=new Vector3(-35,145,18), pixel=p.clone().applyMatrix4(new Matrix4().fromArray(c.matrix))
    assert(pixel.distanceTo(p.project(images[i].cam))<1e-8)
  })
}

const noisy=series(1.25)
for (const photo of noisy) {
  photo.points=photo.points.filter(p=>p.id%3!==1)
  for (const p of photo.points) if (p.id===2) {p.u+=64;p.v-=14}
}
const result=calibrate(noisy)
assert(Math.abs(result.focalRatio-ratio)<.004)
result.cameras.forEach((c,i)=>{
  assert(c.rms<1 && c.maxError<1.5 && c.confidence>0 && c.confidence<=1)
  assert.deepEqual(c.rejectedIds,[2])
  assert(c.warnings.length===1)
  const p=new Vector3(30,165,12)
  const d=p.clone().applyMatrix4(new Matrix4().fromArray(c.matrix)).distanceTo(p.project(noisy[i].cam))
  assert(d<.006)
})
assert.throws(()=>calibrate([]),e=>e.index===-1)
assert.throws(()=>calibrate([capture(0,90),capture(20,90)]),e=>e.index===-1)
assert.throws(()=>calibrate([exact[0],{...exact[1],points:exact[1].points.slice(0,4)}]),e=>e.index===1)
assert.throws(()=>calibrate([{...exact[0],points:exact[0].points.slice(0,20)}]),e=>e.index===0)
assert.throws(()=>calibrate([{...exact[0],points:exact[0].points.map(p=>({...p,v:NaN}))}]),e=>e.index===0)

// A different focal length on a tilted view cannot be explained by camera
// translation alone. A mirrored print must not be accepted as a valid pose.
const changed=series(.5)
for (const p of changed[5].points) {
  p.u=800+1.3*(p.u-800)
  p.v=600+1.3*(p.v-600)
}
assert.throws(()=>calibrate(changed),e=>e.index===5)
const mirrored=series(0)
for (const p of mirrored[2].points) p.u=mirrored[2].width-p.u
assert.throws(()=>calibrate(mirrored),e=>e.index===2)
