import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry, BufferGeometry, Float32BufferAttribute, Matrix4, Vector3} from '../dist/t.js'
import {camera, distanceField, orbit} from '../dist/v2/auto9/orbit.js'
import {focal35, lens} from '../dist/v2/auto9/lens.js'
import {diagnostics} from '../dist/v2/auto9/check.js'

// Construct a JPEG header with a non-EXIF segment followed by APP1.
// Use a sliced view to exercise the byte offset handling of the TIFF parser.
function header(little, equivalent, tag = 0xa405) {
  const bytes = new Uint8Array(74).subarray(7)
  bytes.set([0xff,0xd8, 0xff,0xe0,0,4,0,0, 0xff,0xe1,0,52, 69,120,105,102,0,0])
  const tiff = new DataView(bytes.buffer,bytes.byteOffset+18)
  const u16 = (i,n) => tiff.setUint16(i,n,little)
  const u32 = (i,n) => tiff.setUint32(i,n,little)
  u16(0,little ? 0x4949 : 0x4d4d)
  u16(2,42)
  u32(4,8)
  u16(8,1)
  u16(10,0x8769); u16(12,4); u32(14,1); u32(18,26)
  u16(26,1)
  u16(28,tag); u16(30,3); u32(32,1); u16(36,equivalent)
  bytes.set([0xff,0xd9],62)
  return bytes
}

test('JPEG EXIF reads 35 mm equivalent in either TIFF byte order, ignoring unrelated tags', () => {
  for (const order of [true,false]) {
    assert.equal(focal35(header(order,47)),47)
    assert.equal(focal35(header(order,47,0x920a)),null)
    assert.equal(focal35(header(order,0)),null)
    assert.equal(focal35(header(order,47).subarray(0,53)),null)
  }
  assert.equal(focal35(new Uint8Array([0x89,0x50,0x4e,0x47])),null)
})

test('relative focal length follows oriented image diagonal and is resolution-independent', () => {
  const f = lens(300,400,43)
  assert.ok(Math.abs(f*400 - 43*500/Math.hypot(36,24)) < 1e-10)
  assert.equal(lens(600,800,43),f)
  assert.ok(Math.abs(lens(400,300,43)*300 - f*400) < 1e-10)
  assert.equal(lens(300,400,null),lens(300,400,32))
})

test('camera conventions agree with Three.js clip coordinates, eye, roll and ring direction', () => {
  const w=96,h=128,f=.9
  const u=.11,v=-.04
  const c=camera([u,v,Math.log(.75),-.92,.24,.08],f,w,h)
  const X=new Vector3(...c.X),Y=new Vector3(...c.Y),Z=new Vector3(...c.Z)
  const m=new Matrix4().fromArray(c.matrix)
  const project=p=>p.clone().applyMatrix4(m)
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10)
  near(X.length(),1); near(Y.length(),1); near(Z.length(),1)
  near(X.dot(Y),0); near(X.dot(Z),0); near(Y.dot(Z),0)
  const origin=project(new Vector3())
  near(origin.x,2*u*h/w); near(origin.y,-2*v)
  const axis=new Vector3(...c.eye).addScaledVector(Z,2)
  near(project(axis).x,0); near(project(axis).y,0)
  near(project(axis.clone().add(X)).x,f*h/w)
  near(project(axis.clone().add(Y)).y,-f)
  const side=camera([0,0,0,-Math.PI/2,0,0],f,w,h)
  assert.ok(side.eye[0]<0)
  assert.ok(new Vector3(0,0,1).applyMatrix4(m.fromArray(side.matrix)).x>0)
  const top=camera([0,0,0,0,Math.PI/2,0],f,w,h)
  assert.ok(top.eye[1]>0)
  assert.ok(new Vector3(0,0,-1).applyMatrix4(m.fromArray(top.matrix)).y>0)
})

test('silhouette distance is signed and pixel edges are at half-integers', () => {
  const mask=Uint8Array.from([0,0,1,1,1,0,0, 0,0,1,1,1,0,0])
  const row=[-1.5,-.5,.5,1.5,.5,-.5,-1.5]
  assert.deepEqual([...distanceField(mask,7,2)],[...row,...row])
})

test('automatic adjustment recovers perturbed ring angles using only ordered masks and lens data', () => {
  const width=96,height=128,focal=.91
  const solids=[[.3,.96,.26,0,0,0],[.28,.21,.16,.24,.18,.02],[.12,.24,.21,-.11,-.265,.18]]
  const shape=new BufferGeometry()
  const vertices=solids.flatMap(([w,h,d,x,y,z])=>
    [...new BoxGeometry(w,h,d).translate(x,y,z).toNonIndexed().attributes.position.array])
  shape.setAttribute('position',new Float32BufferAttribute(vertices,3))
  const poses=Array.from({length:9},(_,i)=>[
    .032*Math.cos(2*i), .037*Math.sin(i), Math.log(.74+.03*Math.cos(i)),
    i===8?0:-i*Math.PI/4+.047*Math.sin(i), i===8?Math.PI/2:.12+.072*Math.cos(i), .014*Math.cos(2*i)
  ])
  const reference=poses.map(p=>({
    matrix:camera(p,focal,width,height).matrix,width,height,mask:new Uint8Array(width*height).fill(1)
  }))
  // Strip the generating matrices. The optimiser sees neither vertices nor extrinsics.
  const inputs=diagnostics(shape,reference).map(({mask})=>({width,height,focal,mask}))
  const losses=[]
  const result=orbit(inputs,{rounds:10,progress:(_,views)=>losses.push(views.reduce((s,v)=>s+v.rms,0))})
  assert.equal(result.length,9)
  assert.ok(losses.at(-1)<.25*losses[0])
  for (const [i,v] of result.entries()) {
    assert.ok(v.eye.every(Number.isFinite) && v.matrix.every(Number.isFinite))
    assert.ok(v.confidence>0 && v.confidence<=1 && v.error>=0)
    // Translation and scale have a global gauge freedom without a physical marker.
    assert.ok(Math.abs(v.params[3]-poses[i][3])<.05)
    assert.ok(Math.abs(v.params[4]-poses[i][4])<.04)
  }
})

test('incomplete rings, mismatched dimensions, missing lenses and empty masks stop fitting', () => {
  const v={width:20,height:20,focal:1,mask:new Uint8Array(400)}
  const ring=Array(8).fill(v)
  assert.throws(()=>orbit(ring),/8장/)
  assert.throws(()=>orbit([...ring,{...v,height:18}]),/크기/)
  assert.throws(()=>orbit([...ring,{...v,focal:0}]),/렌즈/)
  assert.throws(()=>orbit([...ring,v]),/1번 전경/)
  assert.throws(()=>orbit([{...v,mask:new Uint8Array(2)},...ring]),/마스크/)
})
