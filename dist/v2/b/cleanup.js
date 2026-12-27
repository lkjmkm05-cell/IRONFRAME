import { bits, mat, side } from './mat.js'

// Project the printed ink, not the bounding box of the mat. These coordinates
// use the same y=0 plane and top-left pixel convention as calibrate.js.
function projector(m,w,h) {
  return (x,z)=>{
    const d=m[3]*x+m[11]*z+m[15]
    return d>0 ? {x:w/2*(1+(m[0]*x+m[8]*z+m[12])/d),
                  y:h/2*(1-(m[1]*x+m[9]*z+m[13])/d)} : {x:NaN,y:NaN}
  }
}

function cellSamples(tag,project,w,h) {
  const grid=bits(tag.id), samples=[], pitch=side/7
  for (let row=0;row<7;row++) for (let col=0;col<7;col++) {
    const x=tag.x-side/2+pitch*col, z=tag.z-side/2+pitch*row
    const p=project(x+pitch/2,z+pitch/2)
    if (p.x>=0 && p.x<w && p.y>=0 && p.y<h)
      samples.push({x,z,black:grid[row][col]==='0',i:Math.floor(p.x)+w*Math.floor(p.y)})
  }
  return samples
}

// A single dark surface cannot establish ink color. Require independently
// decoded squares with both tones and a pose consistent with the detections.
function measure({rgba,tags},project,grids) {
  const ink=[], paper=[]
  let count=0
  mat.forEach(({id,corners},k)=>{
    const hit=tags.find(t=>t.id===id)
    if (!hit || !corners.every(({x,z},j)=>{
      const p=project(x,z), q=hit.corners[j]
      return q && Math.hypot(p.x-q.x,p.y-q.y)<3
    })) return
    count++
    for (const {black,i} of grids[k]) (black?ink:paper).push(4*i)
  })
  if (count<3 || ink.length<30 || paper.length<12) return
  const median=(pixels,c)=>pixels.map(i=>rgba[i+c]).sort((a,b)=>a-b)[pixels.length>>1]
  const dark=[0,1,2].map(c=>median(ink,c)), light=[0,1,2].map(c=>median(paper,c))
  const span=light.map((v,c)=>v-dark[c])
  if (Math.min(...span)<65) return
  // Include partially covered edge pixels along the measured ink-paper ramp.
  return (i,header=false,outside=false)=>{
    const r=(rgba[4*i]-dark[0])/span[0], g=(rgba[4*i+1]-dark[1])/span[1]
    const b=(rgba[4*i+2]-dark[2])/span[2]
    const tone=(r+g+b)/3
    const neutral=Math.max(r,g,b)-Math.min(r,g,b)<=.065
    // The thin header rule is blue-grey #879ba1, mixed with white paper.
    const tinted=header && tone>.40 && Math.abs(g-r-.19*(1-tone))<.05 &&
      Math.abs(b-r-.25*(1-tone))<.05
    if ((!neutral && !tinted) || tone<-.18) return 0
    // Faint antialiasing around an object should stay put without merging
    // the entire marker into it. Dark continuations still veto the region.
    if (outside && tone>.50) return 0
    return tone<.18 ? 1 : tone<.91 ? 2 : 3
  }
}

function stencil(w,h,project) {
  const map=new Uint8Array(w*h)
  function print(id,x,z,dx,dz) {
    const q=[project(x,z),project(x+dx,z),project(x+dx,z+dz),project(x,z+dz)]
    const xs=q.map(p=>p.x), ys=q.map(p=>p.y)
    const x0=Math.max(0,Math.floor(Math.min(...xs))-1), x1=Math.min(w,Math.ceil(Math.max(...xs))+1)
    const y0=Math.max(0,Math.floor(Math.min(...ys))-1), y1=Math.min(h,Math.ceil(Math.max(...ys))+1)
    const edges=q.map(({x,y},i)=>{
      const u=q[(i+1)%4].x-x, v=q[(i+1)%4].y-y
      return {x,y,u,v,pad:1.15*Math.hypot(u,v)}
    })
    for (let j=y0;j<y1;j++) for (let i=x0;i<x1;i++) {
      if (edges.every(e=>e.u*(j+.5-e.y)-e.v*(i+.5-e.x)>=-e.pad)) map[i+j*w]=id
    }
  }
  return {map,print}
}

// Optional correction. Flood the *whole* ink-colored component, including
// pixels outside the stencil. A dark part crossing a tag vetoes its removal.
export function cleanMat(image,camera) {
  const {width:w,height:h,mask,tags}=image
  const out=new Uint8Array(mask)
  if (camera?.matrix?.length!==16 || !tags || tags.length<3) return out
  const project=projector(camera.matrix,w,h)
  const grids=mat.map(tag=>cellSamples(tag,project,w,h))
  const tone=measure(image,project,grids)
  if (!tone) return out
  const {map,print}=stencil(w,h,project)
  const seeds=new Uint8Array(mask.length)
  grids.forEach((grid,k)=>{
    let blacks=0, whites=0
    for (const {i,black} of grid) {
      if (black && tone(i)===1) blacks++
      if (!black && tone(i)===3) whites++
    }
    if (blacks<4 || whites<2) return
    for (const {x,z,black,i} of grid) if (black) {
      print(k+1,x,z,side/7,side/7)
      if (tone(i)===1) seeds[i]=1
    }
  })
  // The 100 mm ruler and horizontal header line from mat.sheet(). Text is
  // left for manual review because printed glyphs vary with the font.
  const ruler=mat.length+1, header=ruler+1
  print(ruler,-50,124.875,100,.25)
  for (let x=-50;x<=50;x+=10) {
    const end=Math.abs(x)===50
    print(ruler,x-.125,end?122:123,.25,end?6:2)
  }
  print(header,-93,-124.14,186,.28)
  for (const [z,start] of [[125,50],[-124,93]]) {
    for (let x=-start;x<=start;x+=5) {
      const p=project(x,z)
      if (p.x>=0 && p.y>=0 && p.x<w && p.y<h) seeds[Math.floor(p.x)+w*Math.floor(p.y)]=1
    }
  }
  const seen=new Uint8Array(mask.length), queue=new Int32Array(mask.length)
  for (let i=0;i<mask.length;i++) {
    if (!mask[i] || !map[i] || !seeds[i] || seen[i]) continue
    const id=map[i]
    let end=0, hits=0, dark=0, fits=true
    function add(k) {
      if (!mask[k] || seen[k]) return
      const shade=tone(k,id===header,id<ruler && map[k]!==id)
      if (shade!==1 && shade!==2) return
      if (shade===1) dark++
      seen[k]=1
      queue[end++]=k
    }
    add(i)
    for (let j=0;j<end;j++) {
      const p=queue[j], x=p%w
      if (map[p]!==id) fits=false
      hits+=seeds[p]
      if (x===0 || x===w-1 || p<w || p>=mask.length-w) { fits=false; continue }
      for (let q=p-w;q<=p+w;q+=w) { add(q-1); add(q); add(q+1) }
    }
    if (!fits || (id>=ruler ? hits<9 : hits<3 || dark<end*.48)) continue
    for (let j=0;j<end;j++) {
      // Resampling mixes a foreground edge with the ink behind it. Retain
      // a one-pixel seam at that contact instead of trimming thin armor.
      const p=queue[j]
      let contact=false
      for (let q=p-w;q<=p+w;q+=w) for (let k=q-1;k<=q+1;k++)
        if (mask[k] && !seen[k]) contact=true
      if (!contact) out[p]=0
    }
  }
  return out
}
