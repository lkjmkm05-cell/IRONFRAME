// Nine calibrated pictures, in capture order. Like photo-mesh, each facet
// reads one continuous patch. Use the bind pose to exclude other parts,
// including when a plate subsequently moves away from the surface it hid.
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))

function topology(parts){
  const faces=[]
  for(const piece of parts){
    const {position:p}=piece
    if(!p?.length||p.length%9||!p.every(Number.isFinite))throw Error('파츠 삼각형을 확인하세요.')
    if(piece.flag&&piece.flag.length!==p.length/3)throw Error('파츠 표시 개수를 확인하세요.')
    piece.uv=new Float32Array(p.length/3*2)
    piece.flag=Uint8Array.from(piece.flag||new Uint8Array(p.length/3))
    const edges=new Map()
    for(let i=0;i<p.length;i+=9){
      const ax=p[i+3]-p[i],ay=p[i+4]-p[i+1],az=p[i+5]-p[i+2]
      const bx=p[i+6]-p[i],by=p[i+7]-p[i+1],bz=p[i+8]-p[i+2]
      const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx
      const size=Math.hypot(x,y,z)
      const f={piece,i,area:size/2,n:[x,y,z].map(v=>v/(size||1)),next:[]}
      faces.push(f)
      // A joint may have coincident vertices on two moving pieces. Only
      // faces sharing an edge of the same piece exchange camera votes.
      const keys=[i,i+3,i+6].map(j=>p[j]+','+p[j+1]+','+p[j+2])
      for(let e=0;e<3;e++){
        const a=keys[e],b=keys[(e+1)%3]
        const key=a<b?a+'|'+b:b+'|'+a
        const other=edges.get(key)
        if(other!==undefined){
          f.next.push(other)
          faces[other].next.push(faces.length-1)
        }else edges.set(key,faces.length-1)
      }
    }
  }
  return faces
}

function project(q,j,{piece:{position:p},i},{matrix:m,width,height}){
  for(let v=i;v<i+9;v+=3,j+=3){
    const x=p[v],y=p[v+1],z=p[v+2]
    const w=x*m[3]+y*m[7]+z*m[11]+m[15]
    if(!(w>0))return false
    q[j]=(1+(x*m[0]+y*m[4]+z*m[8]+m[12])/w)*width/2
    q[j+1]=(1-(x*m[1]+y*m[5]+z*m[9]+m[13])/w)*height/2
    q[j+2]=(x*m[2]+y*m[6]+z*m[10]+m[14])/w
  }
  return true
}

// Count covered pixels instead of testing only a centroid. The depth
// buffer includes all parts, even those with no colour of their own.
function raster(faces,view){
  const {width:w,height:h,mask}=view
  const q=new Float64Array(faces.length*9)
  const pixels=new Uint32Array(faces.length),hits=pixels.slice(),sample=pixels.slice()
  const depth=new Float64Array(w*h).fill(Infinity)
  const owner=new Int32Array(w*h).fill(-1)
  for(let f=0;f<faces.length;f++){
    const i=f*9
    if(!project(q,i,faces[f],view))continue
    const x=q[i],y=q[i+1],z=q[i+2],ax=q[i+3]-x,ay=q[i+4]-y,bx=q[i+6]-x,by=q[i+7]-y
    const det=ax*by-bx*ay
    if(Math.abs(det)<1e-9)continue
    const left=Math.floor(Math.min(x,q[i+3],q[i+6])),right=Math.ceil(Math.max(x,q[i+3],q[i+6]))
    const top=Math.floor(Math.min(y,q[i+4],q[i+7])),bottom=Math.ceil(Math.max(y,q[i+4],q[i+7]))
    if(left<0||right>w||top<0||bottom>h)continue
    for(let py=top;py<bottom;py++)for(let px=left;px<right;px++){
      const a=((px+.5-x)*by-(py+.5-y)*bx)/det
      const b=((py+.5-y)*ax-(px+.5-x)*ay)/det
      if(a<0||b<0||a+b>1)continue
      pixels[f]++
      const d=z+a*(q[i+5]-z)+b*(q[i+8]-z),at=py*w+px
      if(d>=-1&&d<=1&&d<depth[at]){depth[at]=d;owner[at]=f}
    }
  }
  for(let j=0;j<owner.length;j++){
    const f=owner[j]
    if(f<0||!mask[j])continue
    const i=f*9
    const cx=(q[i]+q[i+3]+q[i+6])/3,cy=(q[i+1]+q[i+4]+q[i+7])/3
    const dist=t=>(t%w+.5-cx)**2+(Math.floor(t/w)+.5-cy)**2
    if(!hits[f]||dist(j)<dist(sample[f]))sample[f]=j
    hits[f]++
  }
  return {pixels,hits,sample}
}

function scoreViews(faces,views){
  const count=faces.length,scores=new Float32Array(count*9)
  const ratios=new Float32Array(count*9),samples=new Uint32Array(count*9)
  let ids=new Int8Array(count).fill(-1)
  for(const [k,v] of views.entries()){
    const {pixels,hits,sample}=raster(faces,v)
    const priority=(k===0||k===4?2.9:1)*(.72+.28*(v.confidence??1))
    for(let f=0;f<count;f++){
      if(!hits[f])continue
      const {n,piece:{position:p},i}=faces[f]
      const x=v.eye[0]-(p[i]+p[i+3]+p[i+6])/3
      const y=v.eye[1]-(p[i+1]+p[i+4]+p[i+7])/3
      const z=v.eye[2]-(p[i+2]+p[i+5]+p[i+8])/3
      // Winding can differ on mirrored and extruded plates. Actual depth
      // visibility above already rejects the reverse side of closed shells.
      const angle=Math.abs(x*n[0]+y*n[1]+z*n[2])/(Math.hypot(x,y,z)||1)
      const ratio=hits[f]/pixels[f],j=9*f+k
      ratios[j]=ratio
      samples[j]=sample[f]
      scores[j]=priority*(angle+.06)*ratio**3
      if(ids[f]===-1||scores[j]>scores[9*f+ids[f]])ids[f]=k
    }
  }
  const votes=new Float32Array(9)
  for(let pass=0;pass<3;pass++){
    const prev=ids
    ids=prev.slice()
    for(let f=0;f<count;f++){
      if(prev[f]<0)continue
      votes.fill(0)
      const {n,next}=faces[f]
      for(const g of next){
        if(prev[g]<0)continue
        const m=faces[g].n
        const cosine=Math.abs(n[0]*m[0]+n[1]*m[1]+n[2]*m[2])
        if(cosine>.67)votes[prev[g]]+=cosine
      }
      let best=0
      for(let k=0;k<9;k++){
        const score=scores[9*f+k]*(1+.45*votes[k])
        if(score>best){best=score;ids[f]=k}
      }
    }
  }
  return {ids,ratios,samples}
}

// Copy only foreground. Bleed nearest foreground a short distance for
// bilinear filtering. These extra pixels never count as observations.
function tile(data,view,k){
  const {width:w,height:h,rgba,mask}=view
  const stride=3*w,base=(k%3)*w+Math.floor(k/3)*h*stride
  let edge=[]
  const at=j=>4*(base+(j%w)+Math.floor(j/w)*stride)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const j=y*w+x
    if(!mask[j])continue
    const o=at(j)
    data[o]=rgba[4*j];data[o+1]=rgba[4*j+1];data[o+2]=rgba[4*j+2];data[o+3]=255
    if(!mask[j-w]||!mask[j+w]||!mask[j-1]||!mask[j+1])edge.push(j)
  }
  for(let n=0;n<8;n++){
    const next=[]
    for(const j of edge){
      const o=at(j)
      for(const t of [j-1,j+1,j-w,j+w]){
        if(t<0||t>=mask.length||Math.abs(t%w-j%w)>1)continue
        const dest=at(t)
        if(data[dest+3])continue
        for(let c=0;c<4;c++)data[dest+c]=data[o+c]
        next.push(t)
      }
    }
    edge=next
  }
}

// All three vertices get the same status: direct photo (0), estimated
// geometry or limited colour evidence (1), no usable photograph (2).
export function texture(pieces,views){
  if(views?.length!==9)throw Error('사진 9장이 필요합니다.')
  const {width:w,height:h}=views[0]
  for(const v of views){
    if(v.width!==w||v.height!==h||!Number.isInteger(w)||!Number.isInteger(h)||w<=0||h<=0||
       v.rgba?.length!==w*h*4||v.mask?.length!==w*h||v.matrix?.length!==16||v.eye?.length!==3||
       !v.matrix.every(Number.isFinite)||!v.eye.every(Number.isFinite))throw Error('사진 크기와 카메라 정보를 확인하세요.')
  }
  const faces=topology(pieces)
  const {ids,ratios,samples}=scoreViews(faces,views)
  const width=3*w,height=3*h,data=new Uint8ClampedArray(width*height*4)
  views.forEach((view,k)=>tile(data,view,k))
  const coverage=Object.create(null),q=new Float64Array(9)
  for(let f=0;f<faces.length;f++){
    const face=faces[f],{piece,i,area}=face
    const {flag,uv,id}=piece
    const tally=coverage[id]??={direct:0,estimated:0,unseen:0,area:[0,0,0],views:Array(9).fill(0)}
    let donor=f
    // Permit only one step across a shared edge. Do not flood-fill a
    // hidden surface from another plate or an already extrapolated face.
    if(ids[f]<0){
      let best=0
      for(const j of face.next){
        if(ids[j]<0)continue
        const value=ratios[9*j+ids[j]]
        if(value>best){best=value;donor=j}
      }
    }
    const k=ids[donor],index=9*donor+k
    const status=Math.max(flag[i/3],flag[i/3+1],flag[i/3+2],
      k<0?2:donor!==f||ratios[index]<.93?1:0)
    flag.fill(status,i/3,i/3+3)
    tally.area[status]+=area
    tally[['direct','estimated','unseen'][status]]++
    if(status===2)continue
    tally.views[k]++
    const patch=donor===f&&ratios[index]>=.87
    if(patch)project(q,0,face,views[k])
    const sample=samples[index]
    for(let a=0;a<3;a++){
      const x=patch?clamp(q[3*a],.5,w-.5):sample%w+.5
      const y=patch?clamp(q[3*a+1],.5,h-.5):Math.floor(sample/w)+.5
      uv[i/3*2+a*2]=(k%3*w+x)/width
      uv[i/3*2+a*2+1]=(Math.floor(k/3)*h+y)/height
    }
  }
  return {width,height,data,coverage}
}
