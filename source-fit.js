import {sockets} from './crop-list.js'
import {singlePart} from './parts.js'
import {wrists} from './photo-detail.js'
const limit=(v,a,b)=>Math.max(a,Math.min(b,v))
// Use edge density and colour changes to locate a compact face between
// tall accessories. A uniform fin above the head should not set neck height.
export function centerDetail(p,m){
 const [left,top,width,h]=p.bounds
 const H=m.floor-m.neck
 if(m.adjusted||m.index!==0||width>h*1.04)return
 const towers=[]
 for(const sign of [-1,1]){
  let best=0
  for(let i=Math.round(.17*h);i<.35*h;i+=2){
   const x=Math.round(m.x+sign*i)
   if(x<left||x>=left+width)continue
   let first=Infinity,n=0
   for(let y=0;y<h*.65;y++)if(p.mask[(top+y)*p.w+x]){first=Math.min(first,y);n++}
   if(first<.115*h)best=Math.max(best,n/h)
  }
  towers.push(best)
 }
 if(!m.wide&&Math.min(...towers)<.37)return
 const r=Math.max(4,Math.round(.052*H)),d=p.raw.data
 let peak=0,center
 for(let j=top+r;j<top+.34*h;j+=3)for(let i=Math.round(m.x-.09*h);i<m.x+.09*h;i+=3){
  let score=0,count=0
  for(let y=j-r;y<j+r;y+=2)for(let x=i-r;x<i+r;x+=2){
   const a=y*p.w+x
   if(!p.mask[a]||!p.mask[a+2]||!p.mask[a+p.w*2])continue
   count++
   for(const b of [a+2,a+p.w*2]){
    let diff=0
    for(let c=0;c<3;c++)diff+=Math.abs(d[4*a+c]-d[4*b+c])
    score+=Math.min(260,diff)
   }
  }
  score*=1-.27*Math.abs(i-m.x)/(.09*h)
  if(count>.5*r*r&&score>peak){peak=score;center=[i,j]}
 }
 if(!center||peak<40*r*r||center[1]<m.neck-.014*h)return
 const [x,y]=center
 const neck=Math.min(m.floor-.635*h,y+.067*h)
 if(neck<=m.neck+.025*h)return
 m.neck=neck
 m.hip=Math.max(m.hip,neck+.26*(m.floor-neck))
 m.knee=Math.max(m.knee,m.hip+.31*(m.floor-m.hip))
 m.x=m.x*.65+x*.35
 m.span=Math.min(m.span,.19*(m.floor-m.neck))
 m.wrists=wrists(p,m)
 m.detail={x:x+.32*(x-m.x),y,r}
 return true
}
// Polygon cut on the original pixels, independent of the automatic label map.
export function cut(p,points,name,k=0){
 if(!points||points.length<3)return
 const mask=new Uint8Array(p.mask.length)
 let l=p.w,t=p.h,r=-1,b=-1
 for(let y=0;y<p.h;y++){
  const xs=[]
  points.forEach(([x1,y1],i)=>{
   const [x2,y2]=points[(i+1)%points.length]
   if((y1>y)!==(y2>y))xs.push(x1+(x2-x1)*(y-y1)/(y2-y1))
  })
  xs.sort((a,b)=>a-b)
  for(let i=1;i<xs.length;i+=2)for(let x=Math.max(0,Math.ceil(xs[i-1]));x<Math.min(p.w,xs[i]);x++){
   const a=y*p.w+x
   if(!p.mask[a])continue
   mask[a]=1;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=y
  }
 }
 const bounds=[l,t,r-l+1,b-t+1]
 const o=singlePart({...p,mask,bounds},name,k,0)[0]
 if(o?.shape.skin)return {...o,bounds}
}
// Follow the strongest local colour boundary near each estimated edge.
function snap(p,points){
 const cx=points.reduce((a,b)=>a+b[0],0)/points.length,cy=points.reduce((a,b)=>a+b[1],0)/points.length
 const rgb=p.raw.data,out=[]
 for(let i=0;i<points.length;i++){
  const [a,b]=points[i],[c,d]=points[(i+1)%points.length]
  const n=Math.ceil(Math.hypot(a-c,b-d)/5)
  for(let j=0;j<n;j++){
   let x=a+(c-a)*j/n,y=b+(d-b)*j/n,best=-1,scale=1
   const at=f=>Math.floor(cy+f*(y-cy))*p.w+Math.floor(cx+f*(x-cx))
   for(let q=14;q<=21;q++){
    const t=q/20,u=at(t-.055),v=at(t+.055)
    if(!p.mask[u])continue
    let delta=0
    for(let k=0;k<3;k++)delta+=Math.abs(rgb[u*4+k]-rgb[v*4+k])
    const score=(p.mask[v]?delta:480)-Math.abs(q-19)*21
    if(score>best){scale=t;best=score}
   }
   out.push([cx+scale*(x-cx),cy+scale*(y-cy)])
  }
 }
 return out
}
export function sourceFit(views,entry,fit,issues,auto=true){
 const {p,m,cuts={}}=entry,list=views[0]||=[]
 const H=m.floor-m.neck
 for(const {key,k,name} of sockets){
  const torso=name==='head'||name==='chest'
  if(!torso&&name!=='cap'&&!cuts[key])continue
  const i=list.findIndex(a=>a.name===name&&(!k||k===a.k))
  let points=cuts[key]
  if(!points&&!auto)continue
  if(!points&&m.detail&&torso&&!list[i]?.shape.curved){
   const {x,y,r}=m.detail,mid=x+(x-m.x)*.36
   points=name==='head'?[[x-r*.57,y-r*1.25],[x+r*.25,y-r*1.18],[x+r*.68,y-r*.45],[x+r*1.14,y-r*.93],[x+r*.86,y+.55*r],[x+.4*r,m.neck],[x-.45*r,m.neck],[x-r*1.45,y-.39*r]]:
    [[mid-.155*H,m.neck+.012*H],[mid+.10*H,m.neck-.02*H],[mid+.13*H,m.neck+.085*H],[mid+.115*H,m.neck+.146*H],[mid-.125*H,m.neck+.09*H]]
  }
  if(points){
   const o=cut(p,cuts[key]?points:snap(p,points),name,k)
   if(!o){if(cuts[key])return key;continue}
   if(i<0)list.push(o);else list[i]=o
   for(let j=issues.length-1;j>=0;j--)if(!issues[j].i&&issues[j].name===name&&(!k||issues[j].k===k))issues.splice(j,1)
  }
  const o=i<0?list.find(a=>a.name===name&&a.k===k):list[i]
  if(!o?.shape.skin||o.shape.skin.template||(!points&&o.shape.curved))continue
  const s=o.shape
  if(!torso&&name!=='cap')continue
  if(k){
   if(o.bounds)s.pod=o.bounds.slice(2).map(v=>v/H)
   if(s.pod)s.style='free'
   continue
  }
  const width=o.bounds?o.bounds[2]/H:o.measure?.width
  const height=o.bounds?o.bounds[3]/H:o.measure?.height
  s.style='source'
  s.sourceSize=name==='head'?[limit((width||.14)*964,85,225),limit((height||.14)*964,85,175)]:
   [limit((width||.25)*964,180,330),limit((height||.17)*964,120,240)]
  if(height)s.relativeHeight=height
  if(name==='head')fit.headSize=100
 }
}
