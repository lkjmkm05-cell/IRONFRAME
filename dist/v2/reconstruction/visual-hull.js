// Signed distance to the nearest opposite pixel centre, offset by half a
// pixel so the zero crossing falls on the edge. A background border lets us
// interpolate even when a foreground pixel touches the edge of the image.
export function distanceImage({width, height, mask}) {
  const w = width + 2, h = height + 2
  const bits = new Uint8Array(w * h)
  for (let y = 0; y < height; ++y) {
    bits.set(mask.subarray(y * width, (y + 1) * width), (y + 1) * w + 1)
  }
  const image = new Float32Array(w * h)
  const cost = new Float32Array(w * h)
  const sites = new Int32Array(h), breaks = new Float64Array(h + 1)

  for (let target = 0; target <= 1; ++target) {
    // Horizontal squared distances. Missing sites cost more than the
    // diagonal of the image, keeping the vertical pass finite.
    for (let start = 0; start < bits.length; start += w) {
      let d = w + h
      for (let i = start; i < start + w; ++i) {
        d = bits[i] === target ? 0 : d + 1
        cost[i] = d * d
      }
      d = w + h
      for (let i = start + w - 1; i >= start; --i) {
        d = bits[i] === target ? 0 : d + 1
        cost[i] = Math.min(cost[i], d * d)
      }
    }
    // For each column form the lower envelope of cost[q] + (y-q)^2.
    // Each row enters and leaves the envelope at most once.
    for (let x = 0; x < w; ++x) {
      let k = 0
      sites[0] = 0
      breaks[0] = -Infinity
      breaks[1] = Infinity
      for (let q = 1; q < h; ++q) {
        const base = cost[x + q * w] + q * q
        let split
        for (;;) {
          const p = sites[k]
          split = (base - cost[x + p * w] - p * p) / (2 * (q - p))
          if (split > breaks[k]) break
          --k
        }
        sites[++k] = q
        breaks[k] = split
        breaks[k + 1] = Infinity
      }
      k = 0
      for (let y = 0; y < h; ++y) {
        const i = x + y * w
        if (bits[i] === target) continue
        while (breaks[k + 1] < y) ++k
        const p = sites[k], dy = y - p
        image[i] = (target ? -1 : 1) * (Math.sqrt(cost[x + p * w] + dy * dy) - 0.5)
      }
    }
  }
  return image
}

function validate({width, height, mask, matrix, confidence = 1}, index) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 ||
      !(mask instanceof Uint8Array) || mask.length !== width * height) {
    throw new TypeError(`View ${index}: invalid mask dimensions`)
  }
  let count = 0
  for (let i = 0; i < mask.length; ++i) {
    if (mask[i] > 1) throw new RangeError(`View ${index}: expected a binary mask`)
    count += mask[i]
  }
  if (!count || count === mask.length) throw new RangeError(`View ${index}: empty or full mask`)
  if (matrix?.length !== 16 || !matrix.every(Number.isFinite) ||
      !(matrix[3] || matrix[7] || matrix[11] || matrix[15])) {
    throw new TypeError(`View ${index}: invalid projection matrix`)
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence > 1) {
    throw new RangeError(`View ${index}: invalid confidence`)
  }
  return confidence
}

function intersect(field, size, extent, view, weight) {
  const {width, height, matrix: m} = view
  const image = distanceImage(view), stride = width + 2
  const step = 2 * extent / (size - 1)
  const dx = m[0] * step, dy = m[1] * step, dz = m[2] * step, dw = m[3] * step
  const hw = width / 2, hh = height / 2
  // Blend each uncertain observation with a foreground boundary sample.
  // The implied outward margin is (1-weight)/(2*weight) pixels. The best
  // calibrated views always carve at the measured contour, with zero bias.
  const bias = (1 - weight) * 0.5
  let i = 0
  for (let iz = 0; iz < size; ++iz) {
    const z = iz * step - extent
    for (let iy = 0; iy < size; ++iy) {
      const y = iy * step - extent
      // Column-major projection * view. Only x varies along each row.
      const x0 = m[12] + m[8] * z + m[4] * y - m[0] * extent
      const y0 = m[13] + m[9] * z + m[5] * y - m[1] * extent
      const z0 = m[14] + m[10] * z + m[6] * y - m[2] * extent
      const w0 = m[15] + m[11] * z + m[7] * y - m[3] * extent
      for (let x = 0; x < size; ++x, ++i) {
        const w = w0 + dw * x, depth = z0 + dz * x
        if (w <= 0 || depth < -w || depth > w) {
          field[i] = Math.min(field[i], -0.5)
          continue
        }
        const inv = 1 / w
        // Pixel centres in the padded, top-left-origin distance image.
        const u = hw + 0.5 + (x0 + dx * x) * inv * hw
        const v = hh + 0.5 - (y0 + dy * x) * inv * hh
        if (u < 0.5 || v < 0.5 || u > width + 0.5 || v > height + 0.5) {
          field[i] = Math.min(field[i], -0.5)
          continue
        }
        const a = u | 0, b = v | 0, fx = u - a, fy = v - b
        const j = a + b * stride, k = j + stride
        const top = image[j] + fx * (image[j + 1] - image[j])
        const bottom = image[k] + fx * (image[k + 1] - image[k])
        const d = top + fy * (bottom - top)
        field[i] = Math.min(field[i], weight * d + bias)
      }
    }
  }
}

// Positive inside, x fastest, inclusive samples on [-extent, extent]^3.
// Process one camera at a time to keep scratch space independent of view count.
export function carve(views, {size, extent, progress}) {
  if (!Number.isInteger(size) || size < 2 || !Number.isFinite(extent) || extent <= 0) {
    throw new RangeError('Invalid visual hull grid')
  }
  if (!Array.isArray(views) || !views.length) throw new RangeError('No views to carve')
  const weights = views.map(validate)
  const best = Math.max(...weights)
  const field = new Float32Array(size ** 3).fill(Infinity)
  progress?.(0)
  for (let i = 0; i < views.length; ++i) {
    intersect(field, size, extent, views[i], weights[i] / best)
    progress?.((i + 1) / views.length)
  }
  return field
}
