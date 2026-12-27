// Surface diagnostics only. Each leaf references one original triangle in
// the non-indexed bind mesh. Sort once, then refit the same tree per pose.
function triangleBounds(t, p) {
  const i = t.i
  t.x0 = Math.min(p[i], p[i+3], p[i+6])
  t.x1 = Math.max(p[i], p[i+3], p[i+6])
  t.y0 = Math.min(p[i+1], p[i+4], p[i+7])
  t.y1 = Math.max(p[i+1], p[i+4], p[i+7])
  t.z0 = Math.min(p[i+2], p[i+5], p[i+8])
  t.z1 = Math.max(p[i+2], p[i+5], p[i+8])
}

function merge(t) {
  const {left:a, right:b} = t
  t.x0 = Math.min(a.x0,b.x0)
  t.x1 = Math.max(a.x1,b.x1)
  t.y0 = Math.min(a.y0,b.y0)
  t.y1 = Math.max(a.y1,b.y1)
  t.z0 = Math.min(a.z0,b.z0)
  t.z1 = Math.max(a.z1,b.z1)
}

function tree(items, branches) {
  if (items.length === 1) return items[0]
  let x0=Infinity, y0=Infinity, z0=Infinity, x1=-Infinity, y1=-Infinity, z1=-Infinity
  for (const t of items) {
    x0=Math.min(x0,t.x0); x1=Math.max(x1,t.x1)
    y0=Math.min(y0,t.y0); y1=Math.max(y1,t.y1)
    z0=Math.min(z0,t.z0); z1=Math.max(z1,t.z1)
  }
  const w=x1-x0, h=y1-y0, d=z1-z0
  const center = w>=h && w>=d ? t=>t.x0+t.x1 : h>=d ? t=>t.y0+t.y1 : t=>t.z0+t.z1
  items.sort((a,b)=>center(a)-center(b))
  const mid=items.length>>1
  const left=tree(items.slice(0,mid),branches), right=tree(items.slice(mid),branches)
  const t={left,right,size:items.length,x0,x1,y0,y1,z0,z1}
  branches.push(t)
  return t
}

function prepare({id, position}) {
  if (!position.length || position.length%9) throw new Error('Expected a nonempty triangle list for '+id)
  const leaves=Array.from({length:position.length/9}, (_,k)=>{
    const t={i:9*k, size:1}
    triangleBounds(t,position)
    return t
  })
  const branches=[], root=tree(leaves,branches)
  const eps=1e-7*Math.max(root.x1-root.x0,root.y1-root.y0,root.z1-root.z0)
  const p=new Float64Array(position.length)
  function pose(m) {
    if (m?.length!==16) throw new Error('Missing pose matrix for '+id)
    for (let i=0;i<p.length;i+=3) {
      const x=position[i], y=position[i+1], z=position[i+2]
      p[i]   = m[0]*x+m[4]*y+m[8]*z+m[12]
      p[i+1] = m[1]*x+m[5]*y+m[9]*z+m[13]
      p[i+2] = m[2]*x+m[6]*y+m[10]*z+m[14]
    }
    for (const t of leaves) triangleBounds(t,p)
    for (const t of branches) merge(t)
  }
  return {id,root,eps,p,pose}
}

function edge(p,i,j,a,b,out,k) {
  const t=a/(a-b)
  for (let c=0;c<3;c++) out[k+c]=p[i+c]+t*(p[j+c]-p[i+c])
}

// Cut triangle p against the plane of q. Require a strict straddle so
// shared edges, tangent contacts, degenerate and coplanar faces are ignored.
function cut(p,i,q,j,out,k,eps) {
  const x=q[j],y=q[j+1],z=q[j+2]
  const ux=q[j+3]-x, uy=q[j+4]-y, uz=q[j+5]-z
  const vx=q[j+6]-x, vy=q[j+7]-y, vz=q[j+8]-z
  const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx
  const a=nx*(p[i]-x)+ny*(p[i+1]-y)+nz*(p[i+2]-z)
  const b=nx*(p[i+3]-x)+ny*(p[i+4]-y)+nz*(p[i+5]-z)
  const c=nx*(p[i+6]-x)+ny*(p[i+7]-y)+nz*(p[i+8]-z)
  const tol=eps*Math.sqrt(nx*nx+ny*ny+nz*nz)
  if (Math.min(a,b,c)>=-tol || Math.max(a,b,c)<=tol) return false
  if ((a<0)!==(b<0)) {edge(p,i,i+3,a,b,out,k); k+=3}
  if ((b<0)!==(c<0)) {edge(p,i+3,i+6,b,c,out,k); k+=3}
  if ((c<0)!==(a<0)) edge(p,i+6,i,c,a,out,k)
  return true
}

function scan(A,B,s) {
  let count=0, point
  const eps=Math.max(A.eps,B.eps)
  function visit(a,b) {
    if (a.x0>b.x1 || a.x1<b.x0 || a.y0>b.y1 || a.y1<b.y0 || a.z0>b.z1 || a.z1<b.z0) return
    if (a.size>b.size) {visit(a.left,b); visit(a.right,b); return}
    if (b.size>1) {visit(a,b.left); visit(a,b.right); return}
    if (!cut(A.p,a.i,B.p,b.i,s,0,eps) || !cut(B.p,b.i,A.p,a.i,s,6,eps)) return
    // Both cuts lie on the same line. Use its longest component for a
    // well-conditioned interval comparison and retain a real hit location.
    const x=Math.abs(s[3]-s[0]),y=Math.abs(s[4]-s[1]),z=Math.abs(s[5]-s[2])
    const k=x>=y && x>=z ? 0 : y>=z ? 1 : 2
    const lo=Math.max(Math.min(s[k],s[k+3]),Math.min(s[k+6],s[k+9]))
    const hi=Math.min(Math.max(s[k],s[k+3]),Math.max(s[k+6],s[k+9]))
    if (hi-lo<=eps) return
    if (++count===1) {
      const t=((lo+hi)*.5-s[k])/(s[k+3]-s[k])
      point=[0,1,2].map(c=>s[c]+t*(s[c+3]-s[c]))
    }
  }
  visit(A.root,B.root)
  return count ? {a:A.id,b:B.id,count,point} : null
}

/**
 * Prepare one non-indexed bind-world triangle list per rigid part.
 * Pass column-major bind-world to posed-world matrices keyed by part id.
 * Each returned count is crossing triangle pairs, not penetration depth.
 * Complete enclosure with no surface crossing cannot be detected here.
 */
export function prepareContacts(parts) {
  const bodies=parts.map(prepare), scratch=new Float64Array(12)
  return function evaluate(matrices) {
    for (const body of bodies) body.pose(matrices[body.id])
    const hits=[]
    for (let i=0;i<bodies.length;i++) for (let j=i+1;j<bodies.length;j++) {
      const hit=scan(bodies[i],bodies[j],scratch)
      if (hit) hits.push(hit)
    }
    return hits
  }
}
