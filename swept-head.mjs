import assert from 'node:assert/strict'
import {collar,headPaint} from '../dist/swept-head.js'
import {photoMesh} from '../dist/photo-mesh.js'
const s={W:48,H:62,rgba:new Uint8Array(48*62*4),rows:Array.from({length:62},()=>[0,1])}
for(let i=0;i<48*62;i++)s.rgba.set(i>48*26&&i<48*33?[139,43,52,255]:[71,180,221,255],4*i)
const original=s.rgba.slice(),c=collar(s)
assert.notDeepEqual(c.rgba,s.rgba)
assert.deepEqual(c.rgba.slice(48*35*4),original.slice(48*35*4))
assert(headPaint(s).rgba[4]>180)
const opt={shape:{curved:true,skin:s},crest:360}
const mesh=photoMesh('head',0,opt,137,144,145)
mesh.geometry.computeBoundingBox()
const {min,max}=mesh.geometry.boundingBox
assert(max.y<63&&min.y< -62&&max.x>55&&min.z< -310&&max.z>100)
assert(mesh.geometry.attributes.uv.array.every(n=>n>=0&&n<=1))
photoMesh('chest',0,opt,245,196,175)
assert.deepEqual(s.rgba,original)
