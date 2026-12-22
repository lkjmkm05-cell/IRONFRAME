// Use small, smoothed silhouette samples. No image reads in the game loop.
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
function median(values){
 if(!values.length)return
 values.sort((a,b)=>a-b)
 const j=values.length>>1
 return (values[j]+values[values.length-1-j])*.5
}
function sample(rows,t){
 const a=[],b=[],index=Math.round(clamp(t,0,1)*(rows.length-1)),r=Math.max(1,Math.round(.035*rows.length))
 for(let j=index-r;j<=index+r;j++){
  const pair=rows[j]
  if(!pair||pair[1]-pair[0]<.09)continue
  a.push(pair[0]);b.push(pair[1])
 }
 if(a.length)return [median(a),median(b)]
}
// Measure the front edge across the central armour, ignoring outboard wings.
// Use the forward edge only. Rear fins must not drag the chest backwards.
export function deckProfile(p,up){
 const [x,y,w,h]=p.bounds
 const depth=[]
 for(let n=-8;n<=8;n++){
  const edges=[]
  for(let j=-2;j<=2;j++){
   const col=x+Math.floor(w*(.5+(up?-1:1)*(n*.015+j*.0025)))
   for(let r=0;r<h;r++){
    const row=y+(up?r:h-1-r)
    if(p.mask[row*p.w+col]){edges.push(1-r/h);break}
   }
  }
  depth.push(median(edges)??null)
 }
 const center=median(depth.slice(6,11).filter(Number.isFinite))
 const sides=median([...depth.slice(0,4),...depth.slice(-4)].filter(Number.isFinite))
 if(!Number.isFinite(center+sides))return 0
 return clamp((center-sides)*h/w*3.5,-.04,.13)
}
export function scanSections(skins){
 const curves=[]
 for(const i of [2,6,1,7,3,5]){
  const s=skins[i]
  if(!s?.rows?.length||s.template||s.W/s.H>2.7||s.W/s.H<.17)continue
  if(skins[8-i]===s&&i>4)continue
  const rows=Array.from({length:17},(_,j)=>sample(s.rows,j/16))
  if(rows.filter(Boolean).length<9)continue
  const reverse=(i<4)!==!!s.flip
  const spans=rows.map(pair=>pair&&(reverse?[1-pair[1],pair[0]]:[pair[0],1-pair[1]]))
  const means=[0,1].map(k=>median(spans.slice(3,14).filter(Boolean).map(r=>r[k]))||0)
  curves.push({spans,means,weight:i%2?.32:1})
 }
 return t=>{
  const x=clamp(t,0,1)*16,j=Math.floor(x)
  let sum=0,f=0,b=0
  for(const {spans,means,weight} of curves){
   const a=spans[j],c=spans[j+1]||a
   if(!a)continue
   const value=k=>clamp(means[k]-a[k]-(c[k]-a[k])*(x-j),-.26,.21)*weight
   f+=value(0);b+=value(1);sum+=weight
  }
  return [f/Math.max(1,sum),b/Math.max(1,sum)]
 }
}
export function fitVolume(verts,start,name,h,d,skins,opt){
 const head=name==='head',tune=opt.volume||{},curve=scanSections(skins)
 const gain=(tune.match??100)/100,deck=opt.plan?.deck||0
 const depth=(tune.skull??100)/100,cheek=(tune.jaw??100)/100
 const flare=(tune.flare??100)/100,peak=(tune.ridge??100)/100
 const cache=new Map()
 for(let i=start;i<verts.length;i+=3){
  const x=verts[i],y=verts[i+1],z=verts[i+2],t=clamp(head?(122-y)/116:(14-y)/(h+24),0,1)
  if(!cache.has(t))cache.set(t,curve(t))
  let [front,rear]=cache.get(t)
  const evidence=opt.edges
  if(evidence&&!skins[2]&&!skins[6]){
   const u=t*16,j=Math.floor(u)
   let extra=0,count=0
   for(const i of [2,6])if(evidence[i]){
    const row=evidence[i]
    extra+=row[j]+(u-j)*((row[j+1]??row[j])-row[j]);count++
   }
   if(count)front=front*.6+extra/count*.65
  }
  // Shared positions get identical offsets even across different UV islands.
  if(head){
   const jaw=clamp((t-.48)*2,0,1),weight=clamp((y+16)/35,0,1)
   if(z<0)verts[i+2]=z*(depth+gain*rear*.68*weight)
   else verts[i+2]=z*(1+(cheek-1)*jaw+.52*front*gain*weight)
   verts[i]*=1+(cheek-1)*jaw*.32
  }else{
   const upper=clamp((.9-t)/.5,0,1)
   if(z<=0)verts[i+2]=z*(1+gain*rear*.56)
   else{
    const center=clamp(1.42-Math.abs(x)/80,0,1)
    const raised=upper*(center*(peak-1+deck*gain)+(1-center)*(flare-1))
    const scale=1+raised+front*gain*.45
    const guard=.86+.12*upper*center
    verts[i+2]=z*Math.max(guard,scale)
   }
  }
 }
}

// An arm may obscure the torso completely in profile. In that case use
// only the outer edge as a weak constraint, never the arm's colour.
export function sideEdges(sources){
 const samples={}
 for(const index of [2,6]){
  const {p,m}=sources[index]||{}
  if(!m?.side)continue
  const H=m.floor-m.neck,dir=index===2?1:-1
  for(const name of ['head','chest']){
   const head=name==='head',base=head?m.neck-.135*H:m.neck-.01*H
   const height=head?.135*H:.54*(m.hip-m.neck)
   const edges=[]
   for(let n=0;n<=16;n++){
    const y=Math.round(base+height*n/16),values=[]
    for(let j=Math.max(0,y-2);j<=Math.min(p.h-1,y+2);j++){
     let best=0,gap=0
     for(let u=0;u<H*.28;u++){
      const col=Math.round(m.x)+dir*u
      if(col<0||col>=p.w)break
      if(p.mask[j*p.w+col]){best=u;gap=0}
      else if(++gap>H*.02&&best)break
     }
     if(best>.026*H&&best<H*(head?.155:.25))values.push(best/H)
    }
    edges.push(median(values))
   }
   const valid=edges.filter(Number.isFinite)
   if(valid.length<9)continue
   const mid=median(valid)
   const offsets=edges.map(a=>Number.isFinite(a)?clamp((a-mid)*4,-.16,.16):0)
   ;(samples[name]??={})[index]=offsets
  }
 }
 return samples
}
