import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry, Float32BufferAttribute, Matrix4, PerspectiveCamera} from '../dist/t.js'
import {diagnostics} from '../dist/v2/auto9/check.js'

const geometry = p => new BufferGeometry().setAttribute('position', new Float32BufferAttribute(p,3))
const quad = () => geometry([-1,1,0, 0,1,0, 0,0,0, -1,0,0]).setIndex([0,1,2, 0,3,2, 0,1,2])
function image(rows, matrix = new Matrix4()) {
  return {width:rows[0].length, height:rows.length, mask:Uint8Array.from(rows.join(''), Number), matrix:matrix.elements}
}

test('pixel-centre masks agree for split vertices, reversed winding and repeated faces', () => {
  const v = image(['111000','111000','000000','000000'])
  const shifted = image(['000111','000111','000000','000000'],new Matrix4().makeTranslation(1,0,0))
  for (const g of [quad(),quad().toNonIndexed()]) {
    const [a,b] = diagnostics(g,[v,shifted])
    assert.deepEqual(a,{iou:1,precision:1,recall:1,mask:v.mask})
    assert.deepEqual(b,{iou:1,precision:1,recall:1,mask:shifted.mask})
    assert.notEqual(a.mask,v.mask)
  }
})

test('precision measures excess, recall measures missing foreground', () => {
  const [r] = diagnostics(quad(), [image(['1111','1000','0000','0000'])])
  assert.equal(r.precision,3/4)
  assert.equal(r.recall,3/5)
  assert.equal(r.iou,3/6)
})

test('viewport, near and far clipping retain the visible section of each triangle', () => {
  for (const direction of [1,-1]) {
    const q = quad()
    for (const i of [1,2]) q.attributes.position.setZ(i,2*direction)
    const visible = image(['1000','1000','0000','0000'])
    const [r] = diagnostics(q,[visible])
    assert.deepEqual(r.mask,visible.mask)
  }
  const corner = image(['1000','0000','0000','0000'],new Matrix4().makeTranslation(-.5,.5,0))
  assert.equal(diagnostics(quad(),[corner])[0].iou,1)
})

test('geometry behind the camera cannot project a mirrored foreground', () => {
  const camera = new PerspectiveCamera(90,1,1,10)
  const view = image(['1100','1100','0000','0000'],camera.projectionMatrix)
  assert.equal(diagnostics(quad().translate(0,0,-1),[view])[0].iou,1)
  const [r] = diagnostics(quad().translate(0,0,1),[view])
  assert.deepEqual(r,{iou:0,precision:0,recall:0,mask:new Uint8Array(16)})
})

test('invalid input cannot be scored as a successful view', () => {
  const v = image(['10','00'])
  assert.throws(() => diagnostics(quad(),[]), /사진/)
  assert.throws(() => diagnostics(quad(),[v,image(['00','00'])]), /2번 사진/)
  assert.throws(() => diagnostics(quad(),[image(['02','00'])]), /0과 1/)
  assert.throws(() => diagnostics(quad(),[{...v,width:3}]), /크기/)
  assert.throws(() => diagnostics(quad(),[{...v,matrix:new Float64Array(16)}]), /행렬/)
  assert.throws(() => diagnostics(geometry([1,2,3]),[v]), /삼각형/)
  assert.throws(() => diagnostics(quad().setIndex([0,3,4]),[v]), /꼭짓점/)
  assert.throws(() => diagnostics(quad().translate(NaN,0,0),[v]), /투영 좌표/)
})
