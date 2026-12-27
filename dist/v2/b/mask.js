// Worker/Node port of the color fallback in ../../scan.js. Input is a
// top-left RGBA array at the same resolution as the camera calibration.
function validate({width, height, rgba}) {
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0 ||
      !(rgba instanceof Uint8ClampedArray || rgba instanceof Uint8Array) ||
      rgba.length !== 4 * width * height) {
    throw new TypeError('사진 크기와 RGBA 데이터를 확인하세요.')
  }
}

function borderPalette({width:w, height:h, rgba}) {
  const bins = new Map()
  let clear = 0, total = 0
  for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
    if (x>w*.045 && y>h*.045 && x<w*.955 && y<h*.955) continue
    const j=4*(x+w*y)
    total++
    if (rgba[j+3]<80) { clear++; continue }
    const id = (rgba[j]>>4)*256+(rgba[j+1]>>4)*16+(rgba[j+2]>>4)
    const bin = bins.get(id) || [0,0,0,0]
    for (let i=0; i<3; i++) bin[i] += rgba[j+i]
    bin[3]++
    bins.set(id,bin)
  }
  if (clear>total*.55) return []
  const samples = [...bins.values()].sort((a,b)=>b[3]-a[3])
    .map(([r,g,b,n])=>[r/n,g/n,b/n,n])
  let palette = samples.slice(0,10).filter(a=>a[3]>w*h*.00065)
  for (let it=0; it<5 && palette.length; it++) {
    const sums = palette.map(()=>[0,0,0,0])
    for (const [r,g,b,n] of samples) {
      let best=Infinity, index=0
      for (let i=0; i<palette.length; i++) {
        const [x,y,z]=palette[i]
        const d=(r-x)**2+(g-y)**2+(b-z)**2
        if (d<best) {best=d; index=i}
      }
      if (best>4900) continue
      const sum=sums[index]
      sum[0]+=r*n; sum[1]+=g*n; sum[2]+=b*n; sum[3]+=n
    }
    palette=sums.filter(a=>a[3]).map(([r,g,b,n])=>[r/n,g/n,b/n])
  }
  return palette
}

// Collect four-connected components. Consecutive runs in the queue let
// the caller inspect the original classification without copying each set.
function components(mask, w, foreground, visit, seen, queue) {
  let end=0
  function enqueue(i) {
    if (!seen[i] && mask[i]===foreground) {
      seen[i]=1
      queue[end++]=i
    }
  }
  for (let i=0; i<mask.length; i++) {
    if (seen[i] || mask[i]!==foreground) continue
    const start=end
    enqueue(i)
    let boundary=false
    for (let j=start; j<end; j++) {
      const k=queue[j], x=k%w
      if (x===0 || x===w-1 || k<w || k>=mask.length-w) boundary=true
      if (x>0) enqueue(k-1)
      if (x<w-1) enqueue(k+1)
      if (k>=w) enqueue(k-w)
      if (k<mask.length-w) enqueue(k+w)
    }
    visit(start,end,boundary)
  }
}

export function colorCut(image, threshold=43) {
  validate(image)
  if (!Number.isInteger(threshold) || threshold<0 || threshold>160) {
    throw new RangeError('배경 제거 강도는 0~160의 정수로 설정하세요.')
  }
  const {width:w,height:h,rgba}=image
  const palette=borderPalette(image)
  const n=w*h, mask=new Uint8Array(n)
  const alpha=palette.length ? 90 : Math.min(245,threshold*2)
  for (let j=0; j<n; j++) {
    const k=4*j
    if (rgba[k+3]<=alpha) continue
    let best=1e6
    for (const p of palette) {
      const r=rgba[k]-p[0],g=rgba[k+1]-p[1],b=rgba[k+2]-p[2]
      best=Math.min(best,r*r+g*g+b*b+1.8*((r-g)**2+(g-b)**2))
    }
    mask[j]=+(Math.ceil(Math.fround(Math.sqrt(best)))>threshold)
  }
  // Match the legacy speck threshold and one-pixel gap closure only on
  // the initial cut. Never rerun these operations on a hand-edited mask.
  const queue=new Int32Array(n), runs=[]
  let largest=0
  components(mask,w,1,(start,end)=>{
    largest=Math.max(largest,end-start)
    if (end-start>=30) runs.push(start,end)
  },new Uint8Array(n),queue)
  mask.fill(0)
  for (let i=0; i<runs.length; i+=2) {
    if (runs[i+1]-runs[i]>=largest*.007) {
      for (let j=runs[i]; j<runs[i+1]; j++) mask[queue[j]]=1
    }
  }
  for (let j=2*w; j<n-2*w; j++) {
    if (!mask[j] && ((j%w>0 && j%w<w-1 && mask[j-1] && mask[j+1]) ||
        (mask[j-w] && mask[j+w]))) mask[j]=1
  }
  return mask
}

// A localized peak near sensor clipping is evidence to inspect, not proof
// of specular reflection. Flats and bright edges alone do not qualify.
function hotPixels({width:w,height:h,rgba,mask}) {
  const highlights=new Uint8Array(mask.length)
  const radius=Math.max(2, Math.round(Math.min(w,h)*.012))
  let highlightCount=0
  function light(i) {
    return (rgba[4*i]+2*rgba[4*i+1]+rgba[4*i+2])/4
  }
  function peak(i,d,limit) {
    return mask[i-d] && mask[i+d] && light(i-d)<limit && light(i+d)<limit
  }
  for (let i=0; i<mask.length; i++) {
    if (!mask[i]) continue
    const j=4*i
    if (Math.max(rgba[j],rgba[j+1],rgba[j+2])<251 || light(i)<235) continue
    const x=i%w, y=Math.floor(i/w), limit=light(i)-50
    // One-pixel holes closed by colorCut and anti-aliased paper edges
    // can be much brighter than the part. Ignore isolated boundary pixels.
    if (x<1 || x>=w-1 || !mask[i-1] || !mask[i+1] || !mask[i-w] || !mask[i+w]) continue
    if (Math.max(light(i-1),light(i+1),light(i-w),light(i+w))<225) continue
    const horizontal=x>=radius && x<w-radius
    const vertical=y>=radius && y<h-radius
    if ((horizontal && peak(i,radius,limit)) ||
        (vertical && peak(i,radius*w,limit)) ||
        (horizontal && vertical && (peak(i,radius*(w+1),limit) || peak(i,radius*(w-1),limit)))) {
      highlights[i]=1
      highlightCount++
    }
  }
  return {highlights,highlightCount}
}

export function diagnose(image) {
  validate(image)
  const {width:w,height:h,mask}=image
  if (!(mask instanceof Uint8Array) || mask.length!==w*h || mask.some(v=>v>1)) {
    throw new TypeError('사진에 맞는 0·1 마스크가 필요합니다.')
  }
  const maskWarnings=[], reflectionWarnings=[]
  const seen=new Uint8Array(mask.length), queue=new Int32Array(mask.length)
  let area=0, touchesEdge=false, pieces=0, largest=0, holes=0, pinholes=0
  components(mask,w,1,(a,b,boundary)=>{
    area+=b-a
    touchesEdge ||= boundary
    pieces++
    largest=Math.max(largest,b-a)
  },seen,queue)
  components(mask,w,0,(a,b,boundary)=>{
    if (!boundary) {
      holes++
      if (b-a<=Math.max(4,area*.0001)) pinholes++
    }
  },seen,queue)
  const fraction=area/(w*h)
  if (!area) maskWarnings.push('전경이 비었습니다. 제거 강도를 낮추거나 브러시로 복원하세요.')
  else {
    if (fraction>.85) maskWarnings.push('배경이 많이 남았을 수 있습니다. 전경 범위를 확인하세요.')
    if (fraction<.01) maskWarnings.push('전경이 매우 작습니다. 누락된 부위와 촬영 거리를 확인하세요.')
    if (touchesEdge) maskWarnings.push('마스크가 사진 가장자리에 닿습니다. 배경을 지우고 기체가 잘렸다면 재촬영하세요.')
    if (pieces>4 || largest<area*.9) maskWarnings.push('전경이 여러 조각입니다. 마커와 그림자, 지워진 장갑을 확인하세요.')
    if (pinholes>=4) maskWarnings.push('작은 구멍이 많습니다. 실제 틈인지 확인한 뒤 누락된 부분만 복원하세요.')
  }
  const {highlights,highlightCount}=hotPixels(image)
  if (highlightCount>=Math.max(3,area*.0001)) {
    reflectionWarnings.push('국소 과노출이 의심됩니다. 표시 영역의 무늬가 사라졌다면 빛을 확산해 재촬영하세요.')
  }
  return {
    maskWarnings, reflectionWarnings, warnings:[...maskWarnings,...reflectionWarnings],
    area, fraction, touchesEdge, components:pieces, holes, highlights, highlightCount,
    highlightFraction:area ? highlightCount/area : 0
  }
}

// Ink removal can split an already accepted component into dust. Reapply
// the same minimum area only to pieces that touched the removed ink.
// Never run on a manually corrected mask.
export function removeInkDust(mask,w,before) {
  const seen=new Uint8Array(mask.length), queue=new Int32Array(mask.length)
  const runs=[]
  let largest=0
  components(mask,w,1,(a,b)=>{
    largest=Math.max(largest,b-a)
    runs.push(a,b)
  },seen,queue)
  const min=Math.max(30,largest*.007)
  for (let i=0;i<runs.length;i+=2) {
    const start=runs[i],end=runs[i+1]
    if (end-start>=min) continue
    let residue=false
    for (let j=start;j<end && !residue;j++) {
      const k=queue[j]
      for (const p of [k-w,k+w,k%w?k-1:-1,k%w<w-1?k+1:-1]) if (before[p] && !mask[p]) residue=true
    }
    if (residue) for (let j=start;j<end;j++) mask[queue[j]]=0
  }
}
