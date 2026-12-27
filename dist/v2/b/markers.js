import AR from './vendor/aruco.js'
import CV from './vendor/cv.js'
import { mat } from './mat.js'

const lookup = new Map(mat.map(tag => [tag.id, tag.corners]))

// js-aruco's integer corners lie inside the black rim. Fit the four outer
// white-to-black transitions, then intersect the lines in pixel-edge space.
function refine(grey, corners) {
  const {width:w, height:h, data} = grey
  function sample(x,y) {
    const i=Math.floor(x), j=Math.floor(y)
    if (i<0 || j<0 || i+1>=w || j+1>=h) return NaN
    const a=x-i, b=y-j, k=j*w+i
    return ((1-a)*data[k]+a*data[k+1])*(1-b) + ((1-a)*data[k+w]+a*data[k+w+1])*b
  }
  const lines = corners.map(({x,y},i) => {
    const end=corners[(i+1)%4], dx=end.x-x, dy=end.y-y
    const len=Math.hypot(dx,dy), nx=-dy/len, ny=dx/len
    let n=0, sum=0, u=0, uu=0, su=0
    const count=Math.max(8, Math.min(48, Math.round(len/2)))
    for (let k=0; k<count; k++) {
      const t=.13+.74*(k+.5)/count
      const px=x+t*dx, py=y+t*dy
      let weight=0, offset=0
      for (let j=-6; j<=4; j++) {
        const d=j*.5
        const diff=sample(px+nx*(d-.5),py+ny*(d-.5))-sample(px+nx*(d+.5),py+ny*(d+.5))
        if (diff>6) { weight+=diff; offset+=d*diff }
      }
      if (weight<35) continue
      const s=offset/weight
      n++; sum+=s; u+=t; uu+=t*t; su+=s*t
    }
    const slope=(n*su-sum*u)/(n*uu-u*u)
    const ok=n>count/2 && Math.abs(slope)<4
    const a=nx-(ok?slope*dx/(len*len):0), b=ny-(ok?slope*dy/(len*len):0)
    return {a,b,c:a*x+b*y+(ok?(sum-slope*u)/n:-.5)}
  })
  return corners.map((p,i) => {
    const l=lines[(i+3)%4], r=lines[i], det=l.a*r.b-l.b*r.a
    const x=(l.c*r.b-l.b*r.c)/det, y=(l.a*r.c-l.c*r.a)/det
    if (Math.hypot(x-p.x,y-p.y)<5) return {x:x+.5,y:y+.5}
    return {x:p.x+.5,y:p.y+.5}
  })
}

function center(q) {
  return q.reduce((p,v)=>({x:p.x+v.x/4,y:p.y+v.y/4}),{x:0,y:0})
}
function perimeter(q) {
  return q.reduce((s,p,i)=>s+Math.hypot(p.x-q[(i+1)%4].x,p.y-q[(i+1)%4].y),0)
}

export function detect({width,height,rgba}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || Math.min(width,height)<8 ||
      !rgba || width*height*4!==rgba.length) throw new Error('마커 판독에 필요한 사진 크기를 확인하세요.')
  const ar = new AR.Detector()
  ar.grey.data=new Uint8Array(width*height)
  ar.thres.data=new Uint8Array(width*height)
  ar.binary=new Int32Array((width+2)*(height+2))
  CV.grayscale({width,height,data:rgba},ar.grey)
  const unique=new Map(), ambiguous=new Set()
  for (const radius of [2,5]) {
    CV.adaptiveThreshold(ar.grey,ar.thres,radius,7)
    const contours=CV.findContours(ar.thres,ar.binary)
    // At low elevation the perimeter is still long but the short side can
    // be less than 5% of it. Keep that side in the polygon approximation.
    const quads=ar.findCandidates(contours,Math.min(width,height)*.08,.029,7)
    const candidates=ar.notTooNear(ar.clockwiseCorners(quads),6)
    for (const {id,corners} of ar.findMarkers(ar.grey,candidates,49)) {
      if (!lookup.has(id)) continue
      const prev=unique.get(id)
      if (prev) {
        // Different thresholds can both read the outer and inner rims.
        const a=center(prev.corners), b=center(corners)
        if (Math.hypot(a.x-b.x,a.y-b.y)>8) ambiguous.add(id)
        if (perimeter(prev.corners)>=perimeter(corners)) continue
      }
      unique.set(id,{id,corners})
    }
    if (unique.size===mat.length) break
  }
  const tags=[...unique.values()].filter(tag=>!ambiguous.has(tag.id))
  for (const tag of tags) tag.corners=refine(ar.grey,tag.corners)
  const points=tags.flatMap(({id,corners})=>corners.map(({x:u,y:v},i)=>({id,...lookup.get(id)[i],u,v})))
  return {width,height,points,tags}
}
