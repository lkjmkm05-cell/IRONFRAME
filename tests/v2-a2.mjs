import assert from 'node:assert/strict'
import {extended,holdouts} from '../dist/v2/a2/protocol.js'
import {inputs,viewProjection,cameraAt} from '../dist/v2/validation/cameras.js'
import {assignViews,paint} from '../dist/v2/a2/paint.js'
import {aperture,fitIntake} from '../dist/v2/a2/template.js'
import {Vector3} from '../dist/t.js'

assert.deepEqual(extended.slice(0,9),inputs)
assert.equal(extended.length,17)
assert(extended.slice(9).every(p=>p.yaw%45===0 && p.elevation===35))
assert.equal(new Set([...extended,...holdouts].map(p=>p.yaw+'/'+p.elevation)).size,33)

const side=200
function photo(yaw) {
  const pose={yaw,elevation:0}
  const camera=cameraAt(pose)
  return {pose,width:side,height:side,eye:camera.position.toArray(),confidence:1,
    matrix:viewProjection(camera),mask:new Uint8Array(side**2).fill(1),
    rgba:new Uint8ClampedArray(4*side**2)}
}

// Two overlapping, front-facing triangles. Only the nearer one can use
// the front image even though both centroids project to foreground.
const mesh={
  positions:Float32Array.of(-.8,-.6,.15, .8,-.6,.15, 0,.7,.15, -.3,-.3,0, .3,-.3,0, 0,.3,0),
  indices:Uint32Array.of(0,1,2,3,4,5)
}
const front=photo(0), rear=photo(180)
for (let i=0; i<front.mask.length; i++) front.rgba.set([183,50,30,255],i*4)
assert.deepEqual([...assignViews(mesh,[rear,front],.012)],[1,-1])
const {geometry,texture,unknown}=paint(mesh,[front],.012,true)
assert(unknown>0 && unknown<.5)
assert(geometry.attributes.uv.getY(2)<geometry.attributes.uv.getY(0))
assert.deepEqual([...texture.image.data.slice(0,4)],[128,137,144,255])
assert.deepEqual([...texture.image.data.slice(4,8)],[183,50,30,255])
assert(geometry.attributes.normal.array.every(Number.isFinite))
front.mask.fill(0)
assert.deepEqual([...assignViews(mesh,[front],.012)],[-1,-1])

// Draw a rectangular pocket by intersecting two planes directly. The
// calibration views reveal progressively less of the back wall.
const views=[0,45,315].map(photo)
for (const view of views) {
  const camera=cameraAt(view.pose)
  const origin=camera.position, dir=new Vector3()
  function visible(z) {
    const t=(z-origin.z)/dir.z
    return Math.abs(origin.x+t*dir.x)<.43 && Math.abs(origin.y+t*dir.y)<.32
  }
  for(let y=0;y<side;y++) for(let x=0;x<side;x++) {
    dir.set((x+.5)/100-1,1-(y+.5)/100,0).unproject(camera).sub(origin)
    view.rgba.set(visible(0)&&visible(-.34)?[30,240,80,255]:[220,30,50,255],4*(y*side+x))
  }
}
const size=80,extent=1
const field=Float32Array.from({length:size**3},(_,i)=>Math.floor(i/size**2)<size/2?10:-10)
const mark={box:[55,55,145,145],shell:[100,65],opening:[100,100]}
const result=fitIntake(field,{size,extent},views,mark)
assert(Math.abs(result.depth-.34)<.045)
assert(result.fitIoU>.8)
assert.equal(result.polygon.length,4)
const at=(x,z)=>x+size*(40+size*z)
assert(field[at(40,38)]>0 && result.field[at(40,38)]<0)
assert(result.field[at(40,20)]>0 && result.field[at(70,38)]>0)
assert.throws(()=>aperture(views[0],{...mark,opening:mark.shell}))
assert.throws(()=>fitIntake(field,{size,extent},views.slice(0,2),mark))
