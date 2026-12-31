// Re-bake the existing photo atlas onto independent padded triangle tiles.
// UVs can split at seams, so all blend weights live on welded positions.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const focus=4
const luma=(a,i)=>.2126*a[i]+.7152*a[i+1]+.0722*a[i+2]
function weld(p){
  const nodes=[], lookup=new Map(), indices=new Uint32Array(p.length/3)
  for(let j=0;j<p.length;j+=3){
    const key=p[j]+','+p[j+1]+','+p[j+2]
    if(!lookup.has(key)){
      lookup.set(key,nodes.length)
      nodes.push({x:p[j],y:p[j+1],z:p[j+2],nx:0,ny:0,nz:0,links:new Set(),rgb:[0,0,0]})
    }
    indices[j/3]=lookup.get(key)
  }
  for(let i=0;i<indices.length;i+=3){
    const a=nodes[indices[i]],b=nodes[indices[i+1]],c=nodes[indices[i+2]]
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,u=c.x-a.x,v=c.y-a.y,w=c.z-a.z
    for(const n of [a,b,c]){
      n.nx+=y*w-z*v;n.ny+=z*u-x*w;n.nz+=x*v-y*u
      for(const k of [a,b,c])if(n!==k)n.links.add(k)
    }
  }
  for(const n of nodes){
    const s=Math.hypot(n.nx,n.ny,n.nz)||1
    n.nx/=s;n.ny/=s;n.nz/=s
  }
  return {nodes,indices}
}

function camera(nodes,idx,{matrix:m,eye,confidence=1},w,h,ox,oy,stride,data){
  const xy=new Float64Array(nodes.length*3), weights=new Float32Array(nodes.length)
  const samples=new Int32Array(nodes.length),depth=new Float32Array(w*h)
  nodes.forEach(({x,y,z},i)=>{
    const d=m[3]*x+m[7]*y+m[11]*z+m[15]
    xy[3*i]=.5*w*(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/d)
    xy[3*i+1]=.5*h*(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)
    xy[3*i+2]=1/d
  })
  for(let i=0;i<idx.length;i+=3){
    const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2]
    const x=xy[a],y=xy[a+1],ux=xy[b]-x,uy=xy[b+1]-y,vx=xy[c]-x,vy=xy[c+1]-y
    const det=ux*vy-uy*vx
    if(Math.abs(det)<1e-9)continue
    const endX=Math.min(w,Math.max(x,xy[b],xy[c])),endY=Math.min(h,Math.max(y,xy[b+1],xy[c+1]))
    for(let j=Math.max(0,Math.floor(Math.min(y,xy[b+1],xy[c+1])));j<endY;j++){
      for(let k=Math.max(0,Math.floor(Math.min(x,xy[b],xy[c])));k<endX;k++){
        const r=((k+.5-x)*vy-(j+.5-y)*vx)/det,s=(ux*(j+.5-y)-uy*(k+.5-x))/det
        if(r<0||s<0||r+s>1)continue
        const t=j*w+k
        depth[t]=Math.max(depth[t],xy[a+2]*(1-r-s)+xy[b+2]*r+xy[c+2]*s)
      }
    }
  }
  nodes.forEach((n,i)=>{
    const x=Math.floor(xy[3*i]),y=Math.floor(xy[3*i+1]),d=xy[3*i+2]
    if(d<=0||x<0||x>=w||y<0||y>=h)return
    const j=4*((oy+y)*stride+ox+x)
    if(!j||!data[j+3])return
    const dx=eye[0]-n.x,dy=eye[1]-n.y,dz=eye[2]-n.z
    const facing=(dx*n.nx+dy*n.ny+dz*n.nz)/Math.hypot(dx,dy,dz)
    const visible=clamp(1-(depth[y*w+x]/d-1)*Math.max(w,h)/6,0,1)
    if(facing<=0||visible===0)return
    weights[i]=confidence*visible*Math.pow(facing,4)
    samples[i]=j
  })
  return {xy,weights,samples,ox,oy,w,h}
}

// Estimate a bounded exposure correction from surfaces visible in two or
// more cameras. Exclude shadows and clipped highlights from the estimate.
function balance(cams,nodes,data){
  for(const c of cams)c.offsets=[]
  nodes.forEach((n,i)=>{
    const valid=cams.filter(c=>c.weights[i]>.08&&luma(data,c.samples[i])>30&&luma(data,c.samples[i])<247)
    if(valid.length<2)return
    const level=c=>Math.log(luma(data,c.samples[i]))
    const mean=valid.reduce((s,c)=>s+level(c),0)/valid.length
    for(const c of valid)c.offsets.push(mean-level(c))
  })
  for(const c of cams){
    c.offsets.sort((a,b)=>a-b)
    c.gain=clamp(Math.exp(c.offsets[c.offsets.length>>1]||0),.78,1.35)
  }
  let queue=[]
  nodes.forEach((n,i)=>{
    // 여러 사진을 고르게 섞으면 작은 정렬 오차가 겹친 상으로 보인다. 가장 잘 보이는 사진을 우선한다.
    let best=0,sum=0
    for(const c of cams)best=Math.max(best,c.weights[i])
    if(!best)return
    for(const c of cams)sum+=c.weights[i]=(c.weights[i]/best)**focus
    for(const c of cams){
      c.weights[i]/=sum
      for(let k=0;k<3;k++)n.rgb[k]+=c.weights[i]*data[c.samples[i]+k]*c.gain
    }
    n.ready=true;queue.push(n)
  })
  // Continue only along the mesh. Never copy a picture onto a hidden patch.
  const inferred=nodes.length-queue.length
  while(queue.length){
    const next=new Set()
    for(const n of queue)for(const other of n.links)if(!other.ready)next.add(other)
    for(const n of next){
      const near=[...n.links].filter(m=>m.ready)
      for(const m of near)for(let k=0;k<3;k++)n.rgb[k]+=m.rgb[k]/near.length
    }
    queue=[...next]
    for(const n of queue)n.ready=true
  }
  for(const n of nodes)if(!n.ready)n.rgb=data.slice(0,3)
  return {vertices:nodes.length,inferred,unresolved:nodes.filter(n=>!n.ready).length}
}

export function repaint({packed,data,width,height},views,tile=14){
  const count=packed.length/24,cols=Math.ceil(Math.sqrt(views.length)),rows=Math.ceil(views.length/cols)
  if(!count||!Number.isInteger(count)||!views.length||width%cols||height%rows||
     data.length!==4*width*height||!Number.isInteger(tile)||tile<6)throw Error('사진 배열과 메시 형식을 확인하세요.')
  const {nodes,indices}=weld(packed.subarray(0,count*9))
  const w=width/cols,h=height/rows
  const cams=views.map((v,i)=>camera(nodes,indices,v,w,h,i%cols*w,Math.floor(i/cols)*h,width,data))
  const stats=balance(cams,nodes,data)
  const side=Math.ceil(Math.sqrt(count))*tile,pixels=new Uint8ClampedArray(4*side*side)
  const out=packed.slice(),uv=out.subarray(count*18),span=tile-3
  for(let i=0;i<count;i++){
    const x0=i*tile%side,y0=Math.floor(i*tile/side)*tile
    const a=indices[i*3],b=indices[i*3+1],c=indices[i*3+2]
    for(let j=0;j<3;j++){
      uv[6*i+2*j]=(x0+1.5+(j===1?span:0))/side
      uv[6*i+2*j+1]=(y0+1.5+(j===2?span:0))/side
    }
    const active=cams.filter(t=>t.weights[a]||t.weights[b]||t.weights[c])
    for(let y=0;y<tile;y++)for(let x=0;x<tile;x++){
      let v=Math.max(0,(x-1)/span),s=Math.max(0,(y-1)/span)
      if(v+s>1){const d=v+s;v/=d;s/=d}
      const u=1-v-s,offset=((y0+y)*side+x0+x)*4
      let r=0,g=0,blue=0,total=0
      for(const t of active){
        const q=t.weights[a]*u+t.weights[b]*v+t.weights[c]*s
        if(q<=0)continue
        const m=t.xy
        const ix=Math.floor(m[3*a]*u+m[3*b]*v+m[3*c]*s)
        const iy=Math.floor(m[3*a+1]*u+m[3*b+1]*v+m[3*c+1]*s)
        if(ix<0||iy<0||ix>=w||iy>=h)continue
        const j=4*((iy+t.oy)*width+ix+t.ox)
        if(!j||!data[j+3])continue
        const k=t.gain*q
        r+=data[j]*k;g+=data[j+1]*k;blue+=data[j+2]*k;total+=q
      }
      const f=Math.max(0,1-total)
      const fallback=k=>f*(nodes[a].rgb[k]*u+nodes[b].rgb[k]*v+nodes[c].rgb[k]*s)
      pixels[offset]=r+fallback(0);pixels[offset+1]=g+fallback(1)
      pixels[offset+2]=blue+fallback(2);pixels[offset+3]=255
    }
  }
  return {packed:out,data:pixels,width:side,height:side,stats}
}
