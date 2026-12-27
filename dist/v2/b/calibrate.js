// Mat plane (x,0,z) in mm. Pixel coordinates start at the top-left corner.
// All views share a centered square-pixel lens. Focal length is expressed
// as a fraction of the long image side, including after a 90° EXIF rotation.
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const mul = (a,k) => a.map(v=>v*k)
const add = (a,b) => a.map((v,i)=>v+b[i])
const unit = a => mul(a,1/Math.hypot(...a))
const deg = 180/Math.PI

function fail(message,index=-1) {
  const error = new Error((index<0?'정렬':(index+1)+'번 사진')+' · '+message)
  error.index=index
  throw error
}

// Gauss-Jordan with partial pivoting, one or more right-hand sides.
function solve(rows) {
  const n=rows.length, cols=rows[0].length
  for (let i=0;i<n;i++) {
    let pivot=i
    for (let j=i+1;j<n;j++) if (Math.abs(rows[j][i])>Math.abs(rows[pivot][i])) pivot=j
    const scale=rows[pivot][i]
    if (!(Math.abs(scale)>1e-12)) return null
    const row=rows[pivot]
    rows[pivot]=rows[i]
    rows[i]=row
    for (let k=i;k<cols;k++) row[k]/=scale
    for (let j=0;j<n;j++) if (i!==j) {
      const delta=rows[j][i]
      for (let k=i;k<cols;k++) rows[j][k]-=delta*row[k]
    }
  }
  return rows
}
function accumulate(normal,row,w=1) {
  for (let i=0;i<normal.length;i++) {
    const a=w*row[i]
    for (let j=0;j<row.length;j++) normal[i][j]+=a*row[j]
  }
}

// Scale mat coordinates and center image coordinates to keep the linear
// solve well conditioned. The homogeneous denominator at the origin is 1.
function homography(points) {
  const normal=Array.from({length:8},()=>new Float64Array(9))
  for (const {x,z,u,v} of points) {
    accumulate(normal,[x,z,1,0,0,0,-u*x,-u*z,u])
    accumulate(normal,[0,0,0,x,z,1,-v*x,-v*z,v])
  }
  return solve(normal)?.map(row=>row[8])
}
function residual(h,{x,z,u,v}) {
  const w=1+h[6]*x+h[7]*z
  if (!(w>0)) return Infinity
  const dx=(h[0]*x+h[1]*z+h[2])/w-u
  const dy=(h[3]*x+h[4]*z+h[5])/w-v
  return dx*dx+dy*dy
}

// Reject near-collinear marker centers even if a single row has many corners.
// Such a row fits the ground well locally but extrapolates poorly in height.
function checkSpread(points,index) {
  const ids=new Map()
  for (const {x,z,id} of points) {
    const c=ids.get(id) || [0,0,0]
    c[0]+=x; c[1]+=z; c[2]++
    ids.set(id,c)
  }
  const centers=[...ids.values()].map(([x,z,n])=>[x/n,z/n])
  const size=centers.length
  if (size<3 || points.length<8) fail('서로 다른 마커가 3개 이상 선명하게 보이도록 다시 촬영하세요.',index)
  const mx=centers.reduce((s,p)=>s+p[0],0)/size
  const mz=centers.reduce((s,p)=>s+p[1],0)/size
  let xx=0,xz=0,zz=0
  for (const [x,z] of centers) {
    xx+=(x-mx)**2; xz+=(x-mx)*(z-mz); zz+=(z-mz)**2
  }
  if (!(xx*zz-xz*xz>.006*(xx+zz)**2)) {
    fail('마커가 일렬로 몰렸습니다. 매트의 두 변 이상이 함께 보이도록 찍으세요.',index)
  }
}

function register({width,height,points:corners},index) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || Math.min(width,height)<1 ||
      !Array.isArray(corners) || corners.some(p=>p.id==null || ![p.x,p.z,p.u,p.v].every(Number.isFinite))) {
    fail('사진 크기와 마커 좌표를 확인하세요.',index)
  }
  const side=Math.max(width,height)
  const scale=Math.max(1,...corners.map(p=>Math.hypot(p.x,p.z)))
  const points=corners.map(({x,z,u,v,id})=>({x:x/scale,z:z/scale,u:(u-width/2)/side,v:(v-height/2)/side,id}))
  checkSpread(points,index)
  const limit=Math.max(2/side,6/1600)**2
  let best, cost=Infinity
  function score(sample) {
    const h=homography(sample)
    if (!h) return
    let sum=0
    for (const p of points) sum+=Math.min(limit,residual(h,p))
    if (sum<cost) {cost=sum;best=h}
  }
  score(points)
  let seed=5831
  for (let trial=0;trial<160 && cost>limit;trial++) {
    const sample=new Set()
    while (sample.size<4) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      sample.add(points[Math.floor(seed*points.length/4294967296)])
    }
    score(sample)
  }
  const inliers=best ? points.filter(p=>residual(best,p)<=limit) : []
  if (inliers.length<points.length*.6) fail('마커 위치가 일치하지 않습니다. 매트를 평평하게 펴고 초점을 확인하세요.',index)
  checkSpread(inliers,index)
  const h=homography(inliers)
  if (!h) fail('마커 정렬이 불안정합니다. 촬영 높이를 바꿔 다시 찍으세요.',index)
  const rejectedIds=[...new Set(points.filter(p=>!inliers.includes(p)).map(p=>p.id))]
  return {width,height,index,side,scale,h,points:inliers,rejectedIds}
}

// The two calibrated columns K^-1 Hx and K^-1 Hz must be orthogonal and
// equally long. Both constraints are linear in squared focal length.
function focalSeed({h}) {
  const a=h[0]*h[1]+h[3]*h[4]
  const b=h[6]*h[7]
  const c=(h[0]**2+h[3]**2-h[1]**2-h[4]**2)/2
  const d=(h[6]**2-h[7]**2)/2
  const f=Math.sqrt(-(a*b+c*d)/(b*b+d*d))
  const tilt=2*Math.hypot(b,d)*f*f/(h[0]**2+h[3]**2+f*f*h[6]**2)
  return tilt>.05 && f>.2 && f<5 ? f : NaN
}
function initialPose({h},f) {
  const x=[h[0]/f,h[3]/f,h[6]], z=[h[1]/f,h[4]/f,h[7]]
  const scale=2/(Math.hypot(...x)+Math.hypot(...z))
  const y=unit(cross(z,x))
  return {x:unit(x),z:cross(unit(x),y),t:mul([h[2]/f,h[5]/f,1],scale)}
}
function transform({x,z},{x:X,z:Z,t}) {
  return [0,1,2].map(i=>X[i]*x+Z[i]*z+t[i])
}
function rotate(p,r) {
  const angle=Math.hypot(...r)
  if (!angle) return p
  const axis=mul(r,1/angle), c=Math.cos(angle)
  return add(add(mul(p,c),mul(cross(axis,p),Math.sin(angle))),mul(axis,(1-c)*dot(axis,p)))
}

// Bundle adjustment with a shared log focal length and six independent pose
// increments per image. Eliminate each pose block before the scalar lens solve.
function linearize(view,pose,f,damping) {
  const normal=Array.from({length:7},()=>new Float64Array(8))
  let loss=0
  for (const point of view.points) {
    const q=transform(point,pose)
    if (!(q[2]>0)) fail('카메라 방향을 결정할 수 없습니다. 마커 위치를 확인하세요.',view.index)
    const s=f/q[2], u=q[0]*s, v=q[1]*s
    const du=point.u-u, dv=point.v-v
    const radius=Math.hypot(du,dv), huber=Math.max(1/view.side,2/1600)
    const weight=radius<=huber ? 1 : huber/radius
    loss+=radius<=huber ? radius*radius : huber*(2*radius-huber)
    const local=q.map((x,i)=>x-pose.t[i])
    const gx=[s,0,-u/q[2]], gy=[0,s,-v/q[2]]
    accumulate(normal,[...cross(local,gx),...gx,u,du],weight)
    accumulate(normal,[...cross(local,gy),...gy,v,dv],weight)
  }
  for (let i=0;i<7;i++) normal[i][i]+=damping*(normal[i][i]+1e-8)
  const local=solve(normal.slice(0,6))
  if (!local) fail('자세 추정이 불안정합니다. 마커가 넓게 분포하도록 찍으세요.',view.index)
  const shared=normal[6]
  for (let i=0;i<6;i++) {
    shared[6]-=shared[i]*local[i][6]
    shared[7]-=shared[i]*local[i][7]
  }
  return {local,shared,loss}
}
function refine(views,f) {
  let poses=views.map(view=>initialPose(view,f)), damping=.001
  const blocks=(ps,ratio)=>ps.map((p,i)=>linearize(views[i],p,ratio,damping))
  const sum=(rows,fn)=>rows.reduce((s,row)=>s+fn(row),0)
  for (let iteration=0;iteration<24;iteration++) {
    const rows=blocks(poses,f)
    const delta=sum(rows,r=>r.shared[7])/sum(rows,r=>r.shared[6])
    const nextF=f*Math.exp(delta)
    if (!(nextF>.2 && nextF<5)) {damping*=10;continue}
    const next=poses.map(({x,z,t},i)=>{
      const update=rows[i].local.map(row=>row[7]-delta*row[6])
      const r=update.slice(0,3)
      return {x:rotate(x,r),z:rotate(z,r),t:add(t,update.slice(3,6))}
    })
    const improvement=sum(rows,r=>r.loss)-sum(blocks(next,nextF),r=>r.loss)
    if (improvement>=0) {
      poses=next; f=nextF; damping=Math.max(1e-10,damping/3)
      if (improvement<1e-18) break
    } else damping*=10
  }
  return {poses,f}
}

function describe(view,pose,f) {
  const {width,height,index,scale,points,side,rejectedIds}=view
  const {x,z,t}=pose
  // Internal camera coordinates are right/down/forward. Convert to Three's
  // right/up/backward view basis while retaining mat coordinates in mm.
  const axes=[x,cross(z,x),z], near=1, far=10000
  const eye=axes.map(axis=>-scale*dot(axis,t))
  const up=axes.map(axis=>-axis[1])
  if (!(eye[1]>0)) fail('매트 위쪽에서 찍은 사진과 마커 방향을 확인하세요.',index)
  const focal=f*side, fov=2*deg*Math.atan(height/(2*focal))
  const matrix=new Float64Array(16), worldInverse=new Float64Array(16)
  for (const [i,[a,b,c]] of [...axes,mul(t,scale)].entries()) {
    const w=i===3 ? 1 : 0
    worldInverse.set([a,-b,-c,w],i*4)
    matrix.set([a*2*focal/width,-b*2*focal/height,
      ((far+near)*c-w*2*far*near)/(far-near),c],i*4)
  }
  const errors=points.map(p=>{
    const [a,b,c]=transform(p,pose)
    return side*Math.hypot(f*a/c-p.u,f*b/c-p.v)
  })
  const rms=Math.sqrt(errors.reduce((n,d)=>n+d*d,0)/errors.length)
  const maxError=Math.max(...errors)
  const ref=rms*1600/side
  if (!(ref<=5)) fail('재투영 오차가 큽니다. 같은 렌즈와 배율로 매트 전체를 다시 찍으세요.',index)
  const warnings=[]
  if (ref>2) warnings.push('마커 재투영 오차가 큽니다. 모서리 위치를 확인하세요.')
  if (rejectedIds.length) warnings.push('일부 모서리 제외 · 마커 '+rejectedIds.join(', '))
  const yaw=(deg*Math.atan2(eye[0],eye[2])+360)%360
  const elevation=deg*Math.atan2(eye[1],Math.hypot(eye[0],eye[2]))
  return {width,height,matrix,worldInverse,eye,up,fov,near,far,yaw,elevation,
    rms,maxError,inliers:points.length,rejectedIds,warnings,confidence:1/(1+(ref/3)**2)}
}

export function calibrate(observations) {
  if (!Array.isArray(observations) || !observations.length) fail('마커가 있는 사진을 추가하세요.')
  const views=observations.map(register)
  const estimates=views.map(focalSeed).filter(Number.isFinite).sort((a,b)=>a-b)
  if (!estimates.length) fail('초점거리를 추정할 수 없습니다. 수직 윗면 외에 기울어진 각도에서 촬영하세요.')
  const {poses,f}=refine(views,estimates[estimates.length>>1])
  return {focalRatio:f,cameras:views.map((view,i)=>describe(view,poses[i],f))}
}
