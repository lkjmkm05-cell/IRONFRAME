// One annotated part. All points are clicks in the 768² front photograph.
// The fit has access to input pixels and the hull, never to fixture geometry.
export const annotation = {box:[330,230,439,301], shell:[384,238], opening:[384,265]}

function convex(points) {
  const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
  points.sort(([x,y],[u,v])=>x-u||y-v)
  function chain(list) {
    const out=[]
    for (const p of list) {
      while (out.length>1 && cross(out.at(-2), out.at(-1), p)<=0) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  const hull=chain(points).concat(chain(points.reverse()))
  // Suppress one-pixel stair steps, preserving the fitted corners.
  while (hull.length>3) {
    let min=1.3, index=-1
    for (let i=0; i<hull.length; i++) {
      const a=hull.at(i-1), b=hull[i], c=hull[(i+1)%hull.length]
      const error=cross(a,b,c)/Math.hypot(c[0]-a[0],c[1]-a[1])
      if (error<min) { min=error; index=i }
    }
    if (index<0) break
    hull.splice(index,1)
  }
  return hull
}

const rgb = (view,i) => (view.rgba[4*i]<<16) | (view.rgba[4*i+1]<<8) | view.rgba[4*i+2]

// Exact paint IDs are available only in this synthetic, unlit RGB experiment.
export function aperture(front, {box,shell,opening}) {
  const {width:w,mask}=front, [l,t,r,b]=box
  const trim=rgb(front,shell[1]*w+shell[0])
  const queue=[opening[1]*w+opening[0]], pixels=[], colors=new Set(), seen=new Set(queue)
  for (let i=0; i<queue.length; i++) {
    const j=queue[i], x=j%w, y=Math.floor(j/w)
    if (!mask[j] || rgb(front,j)===trim) continue
    if (x<=l || x>=r || y<=t || y>=b) throw Error('흡입구 마스크가 지정한 영역을 벗어났습니다.')
    colors.add(rgb(front,j))
    pixels.push([x+.5,y+.5])
    for (const k of [j-1,j+1,j-w,j+w]) if (!seen.has(k)) {
      seen.add(k)
      queue.push(k)
    }
  }
  if (pixels.length<16) throw Error('장갑과 흡입구의 색을 분리할 수 없습니다.')
  return {polygon:convex(pixels),colors}
}

function edges(poly) {
  return poly.map(([x,y],i) => {
    const [u,v]=poly[(i+1)%poly.length], len=Math.hypot(u-x,v-y)
    return [(y-v)/len,(u-x)/len,(x*v-y*u)/len]
  })
}
function distance(planes,x,y) {
  let d=Infinity
  for (const edge of planes) d=Math.min(d,edge[0]*x+edge[1]*y+edge[2])
  return d
}

function project(poly,z,{matrix:m,width,height}) {
  return poly.map(([x,y])=>{
    const w=m[3]*x+m[7]*y+m[11]*z+m[15]
    return [width*.5*(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/w),
      height*.5*(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/w)]
  })
}

// At an oblique angle the back panel is visible only through the front hole.
// Fit its setback by matching that overlap against observed slat colors.
function fitDepth(poly,z,views,colors,step) {
  const samples=views.map(view=>{
    const front=project(poly,z,view), planes=edges(front), points=[]
    const xs=front.map(p=>p[0]), ys=front.map(p=>p[1])
    for (let y=Math.floor(Math.min(...ys)); y<=Math.max(...ys); y++) {
      for (let x=Math.floor(Math.min(...xs)); x<=Math.max(...xs); x++) {
        if (distance(planes,x+.5,y+.5)<0) continue
        const j=y*view.width+x
        points.push([x+.5,y+.5,view.mask[j] && colors.has(rgb(view,j))])
      }
    }
    return {view,points}
  })
  let fitIoU=0, depth=0
  const width=Math.max(...poly.map(p=>p[0]))-Math.min(...poly.map(p=>p[0]))
  for (let d=step; d<=width; d+=step/4) {
    let union=0, overlap=0
    for (const {view,points} of samples) {
      const back=edges(project(poly,z-d,view))
      for (const [x,y,observed] of points) {
        const visible=distance(back,x,y)>=0
        if (observed || visible) union++
        if (observed && visible) overlap++
      }
    }
    if (union && overlap/union>fitIoU) {fitIoU=overlap/union; depth=d}
  }
  if (fitIoU<.3) throw Error('사선 사진에서 흡입구 깊이를 확인할 수 없습니다.')
  return {depth,fitIoU}
}

export function fitIntake(field,{size,extent},views,mark=annotation) {
  const front=views.find(v=>v.pose.yaw===0 && v.pose.elevation===0)
  const sides=views.filter(v=>v.pose.elevation===0 && [45,315].includes(v.pose.yaw))
  if (!front || sides.length!==2) throw Error('정면과 양쪽 45° 사진이 필요합니다.')
  const {polygon,colors}=aperture(front,mark)
  const step=2*extent/(size-1)
  const focal=front.width*front.matrix[0]/2, eye=front.eye[2]
  const xy=([x,y],z)=>[(x-front.width/2)*(eye-z)/focal,(front.height/2-y)*(eye-z)/focal]
  const cell=x=>Math.round((x+extent)/step)
  const samples=polygon.map(p=>{
    for (let k=size-1; k>=0; k--) {
      const z=k*step-extent, [x,y]=xy(p,z)
      if (field[cell(x)+size*(cell(y)+size*k)]>0) return z+step*.5
    }
    throw Error('장갑 앞면이 복원 범위 밖에 있습니다.')
  }).sort((a,b)=>a-b)
  const frontZ=samples[samples.length>>1]
  const poly=polygon.map(p=>xy(p,frontZ))
  const {depth,fitIoU}=fitDepth(poly,frontZ,sides,colors,step)
  const planes=edges(poly.slice().reverse())
  const output=field.slice(), floor=frontZ-depth
  // Difference with an angular prism. Retain the closed back of the intake.
  const px=focal/(eye-frontZ)
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const d=distance(planes,x*step-extent,y*step-extent)
    if (d < -2*step) continue
    for (let k=Math.max(0,cell(floor)-2); k<size; k++) {
      const j=x+size*(y+size*k)
      output[j]=Math.min(field[j],px*Math.max(-d,floor-(k*step-extent)))
    }
  }
  return {field:output, depth, fitIoU, frontZ, polygon}
}
