import assert from 'node:assert/strict'
import {journal} from '../dist/v2/artic/edits.js'

const initial = {armL:[1,2,3], handR:[4,5,6]}
const auto = Uint8Array.of(0,0,0,1,2)
const edit = journal(initial), {pins,overrides} = edit
const empty = {pins:0,parts:0,faces:0,strokes:0,canUndo:false}
assert.deepEqual(edit.counts(auto),empty)
assert.equal(edit.undo(),false)
assert.equal(edit.move('armL',[1,2,3]),false)
assert.equal(edit.paint([0,1,2],0,auto),false)
assert.deepEqual(edit.counts(auto),empty)

const drag = [7,8,9]
edit.move('armL',drag)
drag[1] = 99
edit.move('armL',[7,3,4])
assert.equal(edit.counts(auto).pins,1)
edit.undo()
assert.deepEqual(pins.armL,[7,8,9])
assert.deepEqual(initial.armL,[1,2,3])
edit.move('armL',initial.armL)
assert.equal(edit.counts(auto).pins,0)
edit.undo()

edit.paint([0,1,1,2,3],1,auto)
edit.paint(new Set([4]),1,auto)
assert.deepEqual(edit.counts(auto),{pins:1,parts:1,faces:4,strokes:2,canUndo:true})
edit.paint([1,4],2,auto)
assert.deepEqual(edit.counts(auto),{pins:1,parts:2,faces:3,strokes:2,canUndo:true})
assert.equal(overrides.has(4),false)
assert.deepEqual(edit.counts(Uint8Array.of(1,2,1,1,2)),{...empty,pins:1,canUndo:true})
edit.undo()
assert.deepEqual(edit.counts(auto),{pins:1,parts:1,faces:4,strokes:2,canUndo:true})
edit.undo()
edit.paint([0,1,2],0,auto)
assert.equal(overrides.size,0)
assert.equal(edit.counts(auto).strokes,0)
edit.undo()
assert.equal(overrides.size,3)
assert.throws(() => edit.paint([3,10],2,auto))
assert.equal(overrides.size,3)
assert.throws(() => edit.move('missing',[7,8,9]))
assert.throws(() => edit.move('armL',[7,8,NaN]))
assert.deepEqual(auto,Uint8Array.of(0,0,0,1,2))
edit.reset()
assert.deepEqual(edit.counts(auto),empty)
assert.deepEqual(pins,initial)
assert.equal(overrides.size,0)
assert.equal(edit.undo(),false)
