// Worker-only reconstruction. Coordinates and spacing stay in mat millimetres.
import * as T from '../../t.js'
import { carve } from '../reconstruction/visual-hull.js'
import { surfaceNets } from '../reconstruction/surface-nets.js'
import { sharpen } from '../reconstruction/sharpen.js'
import { simplify } from '../reconstruction/simplify.js'
import { paint } from '../a2/paint.js'

const mismatch = '정렬·누끼 · 모든 사진에서 겹치는 형상이 없습니다. 기체 자세와 마커 위치, 지워진 장갑을 확인하세요.'

function inspect(view, index, first) {
  const {width:w, height:h, rgba, mask, matrix, eye, confidence} = view ?? {}
  const label = (index+1) + '번 사진'
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 3 || h < 3 ||
      w !== first.width || h !== first.height || Math.max(w,h) > 800 ||
      !(rgba instanceof Uint8Array || rgba instanceof Uint8ClampedArray) || rgba.length !== 4*w*h) {
    throw Error(label + '의 크기 또는 색상 정보가 잘못되었습니다. 모든 사진을 같은 크기로 다시 불러오세요.')
  }
  if (matrix?.length !== 16 || !matrix.every(Number.isFinite) ||
      ![matrix[3],matrix[7],matrix[11],matrix[15]].some(Boolean) ||
      eye?.length !== 3 || !eye.every(Number.isFinite) || !Number.isFinite(confidence) ||
      !(confidence > 0 && confidence <= 1)) {
    throw Error('정렬 · ' + label + '의 카메라 정보를 확인하세요. 마커를 다시 검출해 주세요.')
  }
  if (!(mask instanceof Uint8Array) || mask.length !== w*h || mask.some(x => x > 1)) {
    throw Error('누끼 · ' + label + '와 일치하는 이진 마스크가 필요합니다.')
  }
  let left=w, top=h, right=-1, bottom=-1
  for (let i=0; i<mask.length; i++) {
    if (!mask[i]) continue
    const x=i%w, y=Math.floor(i/w)
    left=Math.min(left,x); right=Math.max(right,x)
    top=Math.min(top,y); bottom=Math.max(bottom,y)
  }
  if (right < 0) throw Error('누끼 · ' + label + '의 마스크가 비어 있습니다. 브러시로 전경을 복원하세요.')
  if (!left || !top || right===w-1 || bottom===h-1) {
    throw Error('누끼 · ' + label + '의 마스크가 가장자리에 닿습니다. 남은 배경을 지우거나 기체 전체가 나오도록 재촬영하세요.')
  }
  return {left, top, right:right+1, bottom:bottom+1}
}

// Bound the coarse volume by intersecting the back-projected mask rectangles
// with the upper half-space of the mat. This avoids assuming a kit size and
// keeps thin protrusions that a low-resolution preliminary carve might miss.
function estimateBounds(views, rectangles) {
  const planes = [new T.Plane(new T.Vector3(0,1,0), 0)]
  for (const [i, {width:w,height:h,matrix:m,confidence}] of views.entries()) {
    const {left,top,right,bottom} = rectangles[i]
    const pad = 1 + .5/Math.max(.01,confidence)
    function axis(row, lower, upper) {
      // NDC bounds: lower * clip.w <= clip[row] <= upper * clip.w.
      for (const [bound,sign] of [[lower,1],[upper,-1]]) {
        const values = [0,4,8,12].map(j => sign*(m[j+row] - bound*m[j+3]))
        const plane = new T.Plane().setComponents(...values)
        if (plane.normal.lengthSq()) planes.push(plane.normalize())
      }
    }
    axis(0, 2*(left-pad)/w-1, 2*(right+pad)/w-1)
    axis(1, 1-2*(bottom+pad)/h, 1-2*(top-pad)/h)
    axis(2, -1, 1)
  }
  // Every vertex of the convex intersection lies on at least three planes.
  const box = new T.Box3(), ab = new T.Vector3(), cross = new T.Vector3(), point = new T.Vector3()
  for (let i=0; i<planes.length; i++) for (let j=0; j<i; j++) {
    const a=planes[i], b=planes[j]
    ab.crossVectors(a.normal,b.normal)
    for (let k=0; k<j; k++) {
      const c=planes[k], det=ab.dot(c.normal)
      if (Math.abs(det) < 1e-9) continue
      point.copy(ab).multiplyScalar(c.constant)
        .addScaledVector(cross.crossVectors(b.normal,c.normal),a.constant)
        .addScaledVector(cross.crossVectors(c.normal,a.normal),b.constant)
        .multiplyScalar(-1/det)
      if (planes.every(plane => plane.distanceToPoint(point) >= -1e-6)) box.expandByPoint(point)
    }
  }
  if (box.isEmpty()) throw Error(mismatch)
  box.min.y = 0
  const span = box.getSize(new T.Vector3())
  return {center:box.getCenter(new T.Vector3()).toArray(), extent:.55*Math.max(span.x,span.y,span.z)}
}

function extract(views, {center, extent}, size, progress) {
  const step = 2*extent/(size-1)
  // carve() samples around the origin. Translate clip matrices only for this
  // pass, returning vertices to the true camera space before color projection.
  const local = views.map(view => {
    const matrix = Float64Array.from(view.matrix)
    for (let i=0; i<4; i++) {
      matrix[12+i] += matrix[i]*center[0] + matrix[4+i]*center[1] + matrix[8+i]*center[2]
    }
    return {...view, matrix}
  })
  const field = carve(local, {size, extent, progress:t => progress?.(.55*t)})
  let i=0
  for (let z=0; z<size; z++) for (let y=0; y<size; y++) {
    const floor = (center[1] + y*step - extent)/step
    const boundary = !y || !z || y===size-1 || z===size-1
    for (let x=0; x<size; x++,i++) {
      field[i] = Math.min(field[i], floor)
      if (field[i] > 0 && (boundary || !x || x===size-1)) {
        throw Error('정렬 · 복원 영역 밖으로 기체가 잘립니다. 사진의 배율과 마커 위치를 확인하세요.')
      }
    }
  }
  const raw = surfaceNets(field, {size, extent})
  if (!raw.indices.length) throw Error(mismatch)
  progress?.(.62)
  const mesh = simplify(sharpen(raw,step),49500)
  if (!mesh.indices.length) throw Error(mismatch)
  if (mesh.indices.length > 3*50000) {
    throw Error('누끼 · 표면이 너무 복잡해 삼각형 5만 개를 초과했습니다. 마스크의 노이즈와 구멍을 확인하세요.')
  }
  const p = mesh.positions
  for (let j=0; j<p.length; j+=3) {
    p[j] += center[0]
    p[j+1] = Math.max(0,p[j+1]+center[1])
    p[j+2] += center[2]
  }
  return {mesh, step}
}

// Reuse the first result's bounds for 17 photographs so grid alignment and
// voxel size cannot account for apparent changes between the two models.
export function restore(views, {bounds, size=160, progress} = {}) {
  if (!Array.isArray(views) || ![9,17].includes(views.length)) {
    throw Error('복원에는 정렬을 마친 사진 9장 또는 17장이 필요합니다.')
  }
  const rectangles = Array.from(views, (view,index) => {
    try { return inspect(view,index,views[0]) }
    catch (error) { throw Object.assign(error,{index}) }
  })
  bounds ??= estimateBounds(views,rectangles)
  if (bounds.center?.length !== 3 || !bounds.center.every(Number.isFinite) ||
      !(bounds.extent > 0 && Number.isFinite(bounds.extent)) || !Number.isInteger(size) || size<8 || size>256) {
    throw Error('정렬 · 복원 범위 또는 격자 크기가 잘못되었습니다.')
  }
  const {mesh,step} = extract(views,bounds,size,progress)
  progress?.(.8)
  const {geometry,texture,unknown} = paint(mesh,views,step,true)
  if (!(unknown >= 0 && unknown < 1)) {
    texture.dispose()
    geometry.dispose()
    throw Error('정렬·누끼 · 사진 색상을 투영할 표면이 없습니다. 카메라와 전경 위치를 확인하세요.')
  }
  geometry.computeBoundingBox()
  const model = new T.Mesh(geometry, new T.MeshBasicMaterial({map:texture}))
  const warnings=[]
  if (geometry.boundingBox.min.y > 2*step) {
    warnings.push('정렬·누끼 · 기체가 매트에서 떠 있습니다. 발끝 마스크와 카메라 정렬을 확인하세요.')
  }
  if (unknown > .05) {
    warnings.push('색상 투영 · 사진에서 보이지 않는 면은 회색입니다. 가려진 부분과 누끼를 확인하세요.')
  }
  progress?.(1)
  return {model, height:geometry.boundingBox.max.y, triangles:mesh.indices.length/3, unknown, bounds, warnings}
}
