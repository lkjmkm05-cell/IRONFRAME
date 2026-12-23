// A global background palette can erase a light shin against a gradient.
// Use local flanks only when a photographed shin is sparse and both sides
// of its projected axis have a similar, flat background.
export function restoreShins(p,m,items,owner){
 if(m.snap===false||p.editedMask||m.index!==0||m.side)return 0
 const {w,h,raw:{data:d}}=p,H=m.floor-m.neck
 let total=0
 for(const [id,a] of items.entries()){
  if(a.name!=='shin')continue
  const k=id+1
  const foot=items.find(o=>o.name==='foot'&&o.k===a.k)
  if(!foot)continue
  const from=Math.max(0,Math.round(m.knee)),to=Math.min(h,Math.round(m.floor-.125*H))
  if(to-from<.11*H)continue
  const r=Math.round(.115*H),rows=[]
  let area=0,supported=0
  for(let y=from;y<to;y++){
   const v=(y-from)/(to-from)
   const predicted=a.x+(y-a.y)*a.tilt
   const x=Math.round(predicted+(foot.x-predicted)*.58*v)
   let n=0
   for(let u=Math.max(0,x-r);u<=Math.min(w-1,x+r);u++)if(owner[y*w+u]===k)n++
   area+=n;supported+=+(n>2)
   rows.push({x,y})
  }
  if(supported<rows.length*.19||area>rows.length*H*.08)continue
  const moves=[],step=Math.max(2,Math.round(H*.008))
  function sample(x,y){
   const rgb=[0,0,0]
   if(x-step<0||x+step>=w)return
   for(let u=x-step;u<=x+step;u++){
    const i=y*w+u
    if(p.mask[i]||d[4*i+3]<140)return
    for(let c=0;c<3;c++)rgb[c]+=d[4*i+c]/(2*step+1)
   }
   if(Math.min(...rgb)<120)return
   for(let u=x-step;u<=x+step;u++)for(let c=0;c<3;c++)if(Math.abs(d[4*(y*w+u)+c]-rgb[c])>7)return
   return rgb
  }
  for(const row of rows){
   const {x,y}=row
   const l=sample(x-r,y)||sample(x-r-step*3,y),b=sample(x+r,y)||sample(x+r+step*3,y)
   if(!l||!b||l.some((v,i)=>Math.abs(v-b[i])>19))continue
   const hits=[]
   for(let u=x-r+step;u<x+r-step;u++){
    const i=y*w+u
    if(owner[i]===k){hits.push(u);continue}
    if(owner[i]||p.priorMask?.[i]&&!p.mask[i]||d[4*i+3]<140)continue
    let diff=0
    for(let c=0;c<3;c++)diff+=Math.abs(d[4*i+c]-l[c]-(b[c]-l[c])*(u-x+r)/(2*r))
    if(diff>21)hits.push(u)
   }
   let best=0,left,right
   for(let i=0;i<hits.length;){
    const first=i++
    while(i<hits.length&&hits[i]-hits[i-1]<=step*2)i++
    const lo=hits[first],hi=hits[i-1]
    const score=i-first-Math.abs(x-(lo+hi)/2)*.55
    if(score>best&&hi-lo<.19*H){best=score;left=lo;right=hi}
   }
   if(best<.025*H||y>m.floor-.21*H&&(right-left>.125*H||Math.abs((left+right)*.5-x)>.045*H))continue
   row.left=left;row.right=right
  }
  // Reject short horizontal streaks at the sole, including floor shadows.
  const span=Math.max(4,Math.round(.021*H))
  for(let r=0;r<rows.length;r++){
   const {y,left,right}=rows[r]
   if(left==null)continue
   const near=rows.slice(Math.max(0,r-span),r+span+1).filter(v=>v.left!=null)
   if(near.length<span*.65)continue
   const median=key=>near.map(v=>v[key]).sort((a,b)=>a-b)[near.length>>1]
   const end=Math.min(right,median('right')+step)
   for(let u=Math.max(left,median('left')-step);u<=end;u++){
    const j=y*w+u
    if(!owner[j]&&!p.priorMask?.[j]&&d[4*j+3]>=140)moves.push(j)
   }
  }
  const possible=new Set(moves),q=[]
  function visit(i){
   if(!possible.delete(i))return
   owner[i]=k;total++;q.push(i)
  }
  for(const i of moves)if(owner[i-w]===k||owner[i+w]===k||owner[i-1]===k||owner[i+1]===k)visit(i)
  for(let i=0;i<q.length;i++){
   const j=q[i]
   visit(j-w);visit(j+w);visit(j-1);visit(j+1)
  }
 }
 return total
}

// Recheck an unusually flat or fragmented boot crop against the original
// photo. A turned toe can extend outside the predicted ankle socket.
// Prefer a continuous painted region over an adjacent neutral floor shadow.
export function toeRegion(p,m,grid,id){
 if(m.index!==0||m.snap===false||p.editedMask)return
 const a=grid.items[id-1],{w,mask,raw:{data:d}}=p,H=m.floor-m.neck
 const s=Math.sign(a.x-m.x),y0=Math.max(0,Math.floor(m.floor-.18*H))
 const runs=[]
 for(let y=y0;y<m.floor;y++){
  let active=null
  for(let t=Math.ceil(H*.03);t<H*.53;t++){
   const x=Math.round(m.x)+t*s
   if(x<0||x>=w)break
   const i=y*w+x,j=i*4,other=grid.items[grid.owner[i]-1]
   if(!mask[i]||other&&grid.owner[i]!==id)continue
   const c=Math.max(d[j],d[j+1],d[j+2])-Math.min(d[j],d[j+1],d[j+2])
   if(c<36)continue
   if(!active||t-active.end>H*.031){active={y,start:t,end:t,n:0};runs.push(active)}
   active.end=t;active.n++
  }
 }
 const rows=runs.filter(r=>r.n>H*.028&&r.end-r.start<.34*H)
 const anchor=Math.abs(a.x-m.x)
 const groups=[]
 for(const r of rows){
  let group=groups.find(g=>r.y-g.last.y<=4&&r.start<=g.last.end&&r.end>=g.last.start)
  if(!group){group={rows:[],n:0,dist:Infinity};groups.push(group)}
  group.last=r;group.rows.push(r);group.n+=r.n
  group.dist=Math.min(group.dist,Math.max(0,r.start-anchor,anchor-r.end))
 }
 const best=groups.filter(g=>g.dist<.13*H&&g.rows.length>.045*H&&g.n>.002*H*H&&g.last.y>m.floor-.11*H).sort((a,b)=>b.n-a.n)[0]
 if(!best)return
 const next=grid.owner.slice()
 for(let i=y0*w;i<m.floor*w;i++)if(next[i]===id)next[i]=0
 for(const r of best.rows)for(let t=r.start;t<=r.end;t++){
  const i=r.y*w+Math.round(m.x)+s*t
  if(!next[i]&&mask[i])next[i]=id
 }
 return {...grid,owner:next}
}
