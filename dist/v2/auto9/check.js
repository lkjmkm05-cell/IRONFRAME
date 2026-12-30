// Forward projection only. No canvas, renderer, lighting or texture data is
// needed to measure the silhouette of the *final* reconstructed triangles.
function validateView(view, i) {
  const {width, height, mask, matrix} = view ?? {}
  const tag = (i + 1) + '번 사진'
  if (!Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1 ||
      !(mask instanceof Uint8Array) || mask.length !== width * height) {
    throw new TypeError(tag + '의 마스크 크기를 확인하세요.')
  }
  if (matrix?.length !== 16 || !Array.from(matrix).every(Number.isFinite) ||
      !(matrix[3] || matrix[7] || matrix[11] || matrix[15])) {
    throw new TypeError(tag + '의 투영 행렬을 확인하세요.')
  }
  let foreground = 0
  for (const bit of mask) {
    if (bit > 1) throw new RangeError(tag + '의 마스크는 0과 1로 구성해야 합니다.')
    foreground += bit
  }
  if (!foreground) throw new RangeError(tag + '의 마스크가 비어 있습니다.')
  return foreground
}

// Sample the pixel centres. Include both triangle windings and take their
// union, so duplicated faces and hidden surfaces cannot inflate the area.
function fill(mask, width, height, a, b, c) {
  if (a[3] <= 0 || b[3] <= 0 || c[3] <= 0) return
  const ax = (1 + a[0]/a[3])*width/2, ay = (1 - a[1]/a[3])*height/2
  const bx = (1 + b[0]/b[3])*width/2, by = (1 - b[1]/b[3])*height/2
  const cx = (1 + c[0]/c[3])*width/2, cy = (1 - c[1]/c[3])*height/2
  const ux = bx-ax, uy = by-ay, vx = cx-ax, vy = cy-ay
  const area = ux*vy - uy*vx
  if (Math.abs(area) < 1e-12) return
  const sign = Math.sign(area)
  const x0 = Math.max(0, Math.ceil(Math.min(ax,bx,cx) - .5))
  const y0 = Math.max(0, Math.ceil(Math.min(ay,by,cy) - .5))
  const x1 = Math.min(width-1, Math.floor(Math.max(ax,bx,cx) - .5))
  const y1 = Math.min(height-1, Math.floor(Math.max(ay,by,cy) - .5))
  for (let y=y0; y<=y1; y++) {
    for (let x=x0; x<=x1; x++) {
      const dx = x+.5-ax, dy = y+.5-ay
      const u = dx*vy - dy*vx, v = ux*dy - uy*dx
      if (sign*u >= 0 && sign*v >= 0 && sign*(area-u-v) >= 0) mask[y*width+x] = 1
    }
  }
}

// Clip before division by w so a triangle crossing the near plane cannot
// reflect behind-camera vertices onto the sensor or disappear altogether.
function draw(mask, width, height, a, b, c) {
  if (Math.abs(a[2]) <= a[3] && Math.abs(b[2]) <= b[3] && Math.abs(c[2]) <= c[3]) {
    return fill(mask,width,height,a,b,c)
  }
  let polygon = [a,b,c]
  for (const sign of [1,-1]) {
    const depth = p => p[3] + sign*p[2]
    const out = []
    let prev = polygon.at(-1), d = depth(prev)
    for (const p of polygon) {
      const e = depth(p)
      if ((d < 0) !== (e < 0)) {
        const t = d/(d-e)
        out.push(prev.map((v,i) => v + (p[i]-v)*t))
      }
      if (e >= 0) out.push(p)
      prev = p
      d = e
    }
    if (out.length < 3) return
    polygon = out
  }
  for (let i=2; i<polygon.length; i++) fill(mask,width,height,polygon[0],polygon[i-1],polygon[i])
}

// Pixels covered by the projected triangles of an indexed or plain geometry.
export function silhouette({attributes:{position}, index}, {width, height, matrix:m}) {
  const count = index ? index.count : position.count
  const triangle = Array.from({length:3}, () => new Float64Array(4))
  const mask = new Uint8Array(width*height)
  for (let t=0; t<count; t+=3) {
    for (let j=0; j<3; j++) {
      const id = index ? index.getX(t+j) : t+j
      if (!Number.isInteger(id) || id < 0 || id >= position.count) {
        throw new RangeError('삼각형의 꼭짓점 번호가 범위를 벗어났습니다.')
      }
      const x = position.getX(id), y = position.getY(id), z = position.getZ(id)
      const p = triangle[j]
      for (let r=0; r<4; r++) {
        p[r] = m[r]*x + m[r+4]*y + m[r+8]*z + m[r+12]
        if (!Number.isFinite(p[r])) throw new RangeError('메시의 투영 좌표를 계산할 수 없습니다.')
      }
    }
    draw(mask, width, height, triangle[0], triangle[1], triangle[2])
  }
  return mask
}

export function diagnostics(geometry, views) {
  const position = geometry?.attributes?.position, index = geometry?.index
  const count = index ? index.count : position?.count
  if (!position || position.itemSize !== 3 || !Number.isInteger(count) || count < 3 ||
      count % 3 || (index && index.itemSize !== 1)) {
    throw new TypeError('비어 있지 않은 삼각형 메시가 필요합니다.')
  }
  if (!Array.isArray(views) || !views.length) throw new TypeError('비교할 사진이 없습니다.')
  const foreground = Array.from(views, validateView)
  return views.map((view, k) => {
    const reference = view.mask, mask = silhouette(geometry, view)
    let area = 0, shared = 0
    for (let i=0; i<mask.length; i++) {
      area += mask[i]
      shared += mask[i] & reference[i]
    }
    return {
      iou: shared/(area + foreground[k] - shared),
      recall: shared/foreground[k],
      precision: area ? shared/area : 0,
      mask
    }
  })
}
