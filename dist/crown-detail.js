// Sample occupied intervals from the actual outline. Texture alpha cannot
// identify gaps because the atlas extends edge colours into its margins.
const clamp=x=>Math.min(1,Math.max(0,x))
export function crownField(paths){
 const N=112,stride=N+1,sat=new Uint16Array(stride*stride)
 for(let j=0;j<N;j++){
  const y=(j+.5)*1000/N,hits=[]
  for(const loop of paths)for(let i=0;i<loop.length;i++){
   const [a,b]=loop[i],[c,d]=loop[(i+1)%loop.length]
   if((b>y)!==(d>y))hits.push(a+(c-a)*(y-b)/(d-b))
  }
  hits.sort((a,b)=>a-b)
  let sum=0,t=0
  for(let i=0;i<N;i++){
   while(t<hits.length&&hits[t]<(i+.5)*1000/N)t++
   sum+=t%2
   sat[(j+1)*stride+i+1]=sum+sat[j*stride+i+1]
  }
 }
 function coverage(x,y,r){
  const a=Math.max(0,x-r),b=Math.min(N,x+r),c=Math.max(0,y-r)*stride,d=Math.min(N,y+r)*stride
  return (sat[d+b]-sat[d+a]-sat[c+b]+sat[c+a])/(4*r*r)
 }
 // A broad helmet has solid material on at least one side of its edge.
 // Slender branches have little surrounding material even along their spine.
 return (u,v)=>{
  if(v>=.66)return 0
  const x=Math.round(clamp(u)*N),y=Math.round(clamp(v)*N)
  const mass=Math.max(coverage(x,y,14),coverage(x,y+6,14),coverage(x+(u<.5?6:-6),y,14))
  return clamp((.545-mass)/.22)*clamp((.66-v)*6)
 }
}

// Trace a narrow line only when it continues out from a visible head.
// The two flanks must agree on the background. Never take another part's pixels.
export function traceTips(p,m,grid){
 if(m.index!==0||m.snap===false||p.editedMask)return 0
 const {items,owner}=grid,head=items.findIndex(a=>a.name==='head')+1
 if(!head)return 0
 const {w,h,raw:{data:d}}=p,H=m.floor-m.neck
 const radius=Math.max(3,Math.round(.011*H))
 const dist=(a,b)=>Math.abs(d[4*a]-d[4*b])+Math.abs(d[4*a+1]-d[4*b+1])+Math.abs(d[4*a+2]-d[4*b+2])
 let count=0
 for(const sign of [-1,1]){
  const paths=[]
  let prev=new Map(),best
  for(let t=Math.round(.012*H);t<.134*H;t++){
   const x=Math.round(m.x)+t*sign
   if(x<1||x>=w-1)break
   const next=new Map()
   for(let y=Math.max(radius,Math.floor(m.neck-.21*H));y<Math.min(h-radius,m.neck-.042*H);y++){
    const i=y*w+x
    if(owner[i]&&owner[i]!==head||d[i*4+3]<128)continue
    const a=i-w*radius,b=i+w*radius
    const contrast=Math.min(dist(i,a),dist(i,b))
    const stable=contrast>=54&&dist(a,b)<=Math.min(78,contrast*.84)
    let parent
    for(let j=y-1;j<=y+2;j++){
     const q=prev.get(j)
     if(q&&(!parent||q.score>parent.score))parent=q
    }
    if(!parent&&owner[i]!==head)continue
    if(!stable)continue
    const node={i,y,parent,score:(parent?.score||0)+Math.min(contrast,135)-Math.abs((parent?.y??y)-y)*14,
     n:(parent?.n||0)+1,root:parent?.root??y,seen:(parent?.seen||0)+Number(owner[i]===head)}
    next.set(y,node)
    if(node.n>=Math.max(7,.032*H)&&node.seen>=3&&node.root-y>=node.n*.18&&(!best||node.score>best.score))best=node
   }
   prev=next
  }
  if(!best)continue
  for(let q=best;q;q=q.parent){
   if(q.parent&&Math.abs(q.y-q.parent.y)>1)paths.push(q.i+w)
   paths.push(q.i)
   for(const s of [-1,1])for(let j=1;j<=radius*.55;j++){
    const i=q.i+s*j*w
    if(dist(i,q.i)>47||d[i*4+3]<128)break
    paths.push(i)
   }
  }
  for(const i of paths)if(!owner[i]&&d[4*i+3]>=128&&!(p.priorMask?.[i]&&!p.mask[i])){owner[i]=head;count++}
 }
 return count
}

// A pale edge on a pale background often survives only as a highlight
// immediately above a shadow. Require a continuous, outward-rising pair.
export function paleTips(p,m,grid){
 if(m.index!==0||m.snap===false||p.editedMask)return 0
 const {items,owner}=grid,head=items.findIndex(a=>a.name==='head')+1
 if(!head)return 0
 const H=m.floor-m.neck,{w,h,raw:{data:d}}=p
 const radius=Math.max(3,Math.round(H*.012))
 const light=i=>(d[4*i]+d[4*i+1]+d[4*i+2])/3
 let n=0
 for(const dir of [-1,1]){
  const cells=new Set()
  for(let x0=Math.round(H*.015);x0<.069*H;x0+=2){
   const x=Math.round(m.x)+dir*x0
   if(x<=0||x>=w-1)continue
   for(let y=Math.max(radius,Math.round(m.neck-H*.195));y<Math.min(h-radius*2,m.neck-H*.065);y+=2){
    const root=y*w+x
    if(owner[root]!==head)continue
    for(const slope of [.22,.34,.48,.64,.84,1.1,1.4]){
     let seq=[],good=0,gap=0
     for(let t=1;t<.088*H&&x0+t<.136*H;t++){
      const u=x+t*dir,v=y-Math.round(slope*t)
      if(u<0||u>=w||v<radius+2)break
      const j=v*w+u
      if(owner[j]&&owner[j]!==head||d[4*j+3]<128)break
      const bg=light(j-radius*w),below=light(j+radius*w)
      let high=0,low=255
      for(let k=-2;k<=2;k++)high=Math.max(high,light(j+k*w))
      for(let k=1;k<=radius;k++)low=Math.min(low,light(j+k*w))
      if(bg>155&&Math.abs(bg-below)<25&&high>bg+6&&low<bg-4&&high-low>17){
       good++;gap=0
      }else if(++gap>(good<3?Math.round(.019*H):3))break
      seq.push(j)
      if(good>=Math.max(10,H*.022)&&good>=t*.55&&gap===0){
       for(const i of seq)cells.add(i)
       seq=[]
      }
     }
    }
   }
  }
  for(const i of cells)if(!owner[i]&&!(p.priorMask?.[i]&&!p.mask[i])){owner[i]=head;n++}
 }
 return n
}
