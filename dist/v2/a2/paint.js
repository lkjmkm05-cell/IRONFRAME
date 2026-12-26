import * as T from '../../t.js'

// Project grid points into a top-left origin image. The third component is
// inverse camera distance along the optical axis, linear in screen space.
function project(p, {width, height, matrix:m}) {
  const q = new Float32Array(p.length)
  for (let i=0; i<p.length; i+=3) {
    const x=p[i], y=p[i+1], z=p[i+2]
    const w = m[3]*x + m[7]*y + m[11]*z + m[15]
    q[i] = width * .5 * (1 + (m[0]*x + m[4]*y + m[8]*z + m[12])/w)
    q[i+1] = height * .5 * (1 - (m[1]*x + m[5]*y + m[9]*z + m[13])/w)
    q[i+2] = 1/w
  }
  return q
}

// Visibility comes exclusively from the reconstructed triangles. Never read
// depth from the reference or from any of the validation cameras.
function depthBuffer(q, ids, width, height) {
  const depth = new Float32Array(width*height)
  for (let i=0; i<ids.length; i+=3) {
    const a=3*ids[i], b=3*ids[i+1], c=3*ids[i+2]
    const x=q[a], y=q[a+1], z=q[a+2]
    const ux=q[b]-x, uy=q[b+1]-y, vx=q[c]-x, vy=q[c+1]-y
    const det=ux*vy-uy*vx
    if (Math.abs(det)<1e-8) continue
    const x0=Math.max(0, Math.floor(Math.min(x,q[b],q[c])))
    const y0=Math.max(0, Math.floor(Math.min(y,q[b+1],q[c+1])))
    const x1=Math.min(width, Math.ceil(Math.max(x,q[b],q[c])))
    const y1=Math.min(height, Math.ceil(Math.max(y,q[b+1],q[c+1])))
    for (let j=y0; j<y1; j++) for (let k=x0; k<x1; k++) {
      const u=((k+.5-x)*vy-(j+.5-y)*vx)/det
      const v=(ux*(j+.5-y)-uy*(k+.5-x))/det
      if (u<0 || v<0 || u+v>1) continue
      const pos=j*width+k
      depth[pos]=Math.max(depth[pos],z+(q[b+2]-z)*u+(q[c+2]-z)*v)
    }
  }
  return depth
}

function faces({positions:p,indices:t}) {
  const n = new Float32Array(t.length), centers = new Float32Array(t.length)
  const sizes = new Float32Array(t.length/3)
  const links = Array.from({length:p.length/3},()=>[])
  const va=new T.Vector3(), vb=new T.Vector3(), vc=new T.Vector3()
  for (let f=0; f<t.length; f+=3) {
    va.fromArray(p,t[f]*3)
    vb.fromArray(p,t[f+1]*3)
    vc.fromArray(p,t[f+2]*3)
    for (let j=0; j<3; j++) {
      links[t[f+j]].push(f)
      centers[f+j] = (p[3*t[f]+j]+p[3*t[f+1]+j]+p[3*t[f+2]+j])/3
    }
    vb.sub(va).cross(vc.sub(va))
    sizes[f/3]=vb.length()
    vb.normalize().toArray(n,f)
  }
  return {n, centers, links, sizes}
}

// Give each triangle a coherent image patch rather than interpolating
// unrelated camera coordinates along the edges of a UV seam.
export function assignViews(mesh, views, step, info=faces(mesh)) {
  const {indices:t, positions:p} = mesh
  const {n, centers, links} = info
  const count = t.length/3
  const scores = new Float32Array(count*views.length)
  const ids = new Int16Array(count).fill(-1)
  const best = new Float32Array(count)
  views.forEach((view,k) => {
    const {eye, mask, width, height} = view
    const q = project(p,view), mid = project(centers,view)
    const depth = depthBuffer(q,t,width,height)
    for (let f=0; f<t.length; f+=3) {
      const i=f/3, dx=eye[0]-centers[f], dy=eye[1]-centers[f+1], dz=eye[2]-centers[f+2]
      const dot=n[f]*dx+n[f+1]*dy+n[f+2]*dz
      if (dot<=0) continue
      const x=Math.floor(mid[f]), y=Math.floor(mid[f+1])
      if (x<0 || y<0 || x>=width || y>=height) continue
      const j=y*width+x
      if (!mask[j] || 1/mid[f+2]-1/depth[j] > step) continue
      const cosine = dot/Math.sqrt(dx*dx+dy*dy+dz*dz)
      let score = cosine*view.confidence
      // Penalize triangles straddling a silhouette or an occlusion boundary.
      for (let l=0; l<3; l++) {
        const v=3*t[f+l]
        const u=Math.floor(q[v]*.8 + mid[f]*.2), w=Math.floor(q[v+1]*.8 + mid[f+1]*.2)
        const at=w*width+u
        if (!mask[at] || 1/(q[v+2]*.8+mid[f+2]*.2)-1/depth[at]>step) score*=.68
      }
      scores[k*count+i]=score
      if (score>best[i]) {best[i]=score; ids[i]=k}
    }
  })
  // Stabilize camera choice on contiguous plates without crossing creases
  // or assigning an occluded camera to a face.
  const votes = new Float32Array(views.length)
  for (let pass=0; pass<2; pass++) {
    const prev = ids.slice()
    for (let i=0; i<count; i++) {
      if (prev[i]<0) continue
      votes.fill(0)
      const f=i*3
      let total=0
      for (let j=0; j<3; j++) for (const g of links[t[f+j]]) {
        const id=prev[g/3]
        if (g===f || id<0) continue
        const dot=n[f]*n[g]+n[f+1]*n[g+1]+n[f+2]*n[g+2]
        if (dot<.72) continue
        votes[id]+=dot
        total+=dot
      }
      if (!total) continue
      let value=0
      for (let k=0; k<views.length; k++) {
        const score = scores[k*count+i]
        if (score<=0) continue
        const adjusted = score + .24*votes[k]/total
        if (adjusted>value) {value=adjusted; ids[i]=k}
      }
    }
  }
  return ids
}

// Extend valid foreground RGB by two pixels for bilinear sampling only.
// This does not expand the masks used for carving, visibility or scoring.
function atlas(views, columns, rows) {
  const {width:w,height:h}=views[0]
  const stride=columns*w, data=new Uint8Array(4*stride*rows*h)
  views.forEach(({rgba,mask},k)=>{
    const base=(k%columns)*w+Math.floor(k/columns)*stride*h
    for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
      let j=x+y*w
      if (!mask[j]) {
        let near=-1
        for (let r=1; r<=2 && near<0; r++) {
          if (x>=r && mask[j-r]) near=j-r
          else if (x+r<w && mask[j+r]) near=j+r
          else if (mask[j-r*w]) near=j-r*w
          else if (mask[j+r*w]) near=j+r*w
        }
        if (near<0) continue
        j=near
      }
      const o=4*(base+y*stride+x)
      data[o]=rgba[4*j]; data[o+1]=rgba[4*j+1]; data[o+2]=rgba[4*j+2]; data[o+3]=255
    }
  })
  // Reserve a neutral swatch for surfaces not observed by any camera.
  data.set([128,137,144,255])
  const texture = new T.DataTexture(data,stride,rows*h)
  texture.colorSpace = T.SRGBColorSpace
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function paint(mesh, views, step, creased) {
  const {positions:p, indices:t} = mesh
  const info=faces(mesh), {links,n,sizes}=info
  const ids=assignViews(mesh,views,step,info)
  const positions=new Float32Array(3*t.length), normals=new Float32Array(3*t.length)
  const uv=new Float32Array(2*t.length)
  const cols=Math.ceil(Math.sqrt(views.length)), rows=Math.ceil(views.length/cols)
  const texture=atlas(views,cols,rows)
  const vector=new T.Vector3()
  let unknown=0, area=0
  for (let f=0; f<t.length; f+=3) {
    const id=ids[f/3]
    area+=sizes[f/3]
    if (id<0) unknown+=sizes[f/3]
    for (let l=0; l<3; l++) {
      const i=f+l, j=3*t[i], x=p[j], y=p[j+1], z=p[j+2]
      positions[3*i]=x; positions[3*i+1]=y; positions[3*i+2]=z
      if (id<0) {
        uv[2*i]=.5/texture.image.width
        uv[2*i+1]=.5/texture.image.height
      } else {
        const m=views[id].matrix
        const w=m[3]*x+m[7]*y+m[11]*z+m[15]
        uv[2*i]=(id%cols + .5 + .5*(m[0]*x+m[4]*y+m[8]*z+m[12])/w)/cols
        uv[2*i+1]=(Math.floor(id/cols)+.5-.5*(m[1]*x+m[5]*y+m[9]*z+m[13])/w)/rows
      }
      vector.set(0,0,0)
      for (const g of links[t[i]]) {
        if (creased && n[f]*n[g]+n[f+1]*n[g+1]+n[f+2]*n[g+2]<.78) continue
        const weight=sizes[g/3]
        vector.x+=n[g]*weight; vector.y+=n[g+1]*weight; vector.z+=n[g+2]*weight
      }
      vector.normalize().toArray(normals,3*i)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3))
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
  return {geometry,texture,unknown:unknown/area}
}
