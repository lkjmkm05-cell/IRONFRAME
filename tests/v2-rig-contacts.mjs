import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4 } from '../dist/t.js'
import { prepareContacts } from '../dist/v2/rig-trial/contacts.js'

const identity = new Matrix4().elements
const flat = [-1,-1,0, 1,-1,0, 0,1,0]
const blade = [0,-.5,-1, 0,-.5,1, 0,.5,0]
const body = (id, xyz) => ({id,position:new Float32Array(xyz)})
const check = other => prepareContacts([body('a',flat),body('b',other)])({a:identity,b:identity})

test('counts interior crossings and records a point inside both surfaces', () => {
  assert.deepEqual(check(blade), [{a:'a',b:'b',count:1,point:[0,0,0]}])
  // The two planes cross both triangles but their intersection intervals do not overlap.
  assert.deepEqual(check([.875,0,-1, .875,0,1, .875,.5,0]), [])
})

test('ignores shared seams, coplanar faces, point contacts and zero-area triangles', () => {
  assert.deepEqual(check([-1,-1,0, 1,-1,0, 0,0,1]), [])
  assert.deepEqual(check(flat), [])
  assert.deepEqual(check([0,1,0, 0,1,-1, 0,2,1]), [])
  assert.deepEqual(check([0,0,1, 0,0,-1, 0,0,0]), [])
})

test('refits a moving tree and preserves bind coordinates and previous results', () => {
  const a=body('a',flat), b=body('b',[...blade,...blade.map((x,i)=>i%3===0 ? x+.125 : x)])
  const evaluate=prepareContacts([a,b])
  const m=new Matrix4().makeRotationZ(Math.PI/2).setPosition(2,3,4).elements
  const hits=evaluate({a:m,b:m})
  assert.equal(hits.length,1)
  assert.equal(hits[0].count,2)
  assert.deepEqual(evaluate({a:identity,b:m}),[])
  assert.equal(evaluate({a:identity,b:identity})[0].count,2)
  assert.deepEqual(hits[0].point,[2,3,4])
  assert.deepEqual([...a.position],flat)
})
