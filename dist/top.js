import {shoulderSections} from './articulation.js'
import {deckProfile} from './upper-volume.js'
import {overhead} from './curved.js'
// Look for a coherent painted silhouette when border sampling also removed
// part of the desk or accepted the floor beyond it. Retain the original mask
// for neutral builds and already transparent inputs.
export function topMask(p){
 const {w,h,raw:{data:d}}=p
 const mask=new Uint8Array(w*h),q=new Int32Array(w*h)
 let best=0,chosen,clear=0
 for(let i=0;i<mask.length;i++){
  const r=d[i*4],g=d[i*4+1],b=d[i*4+2]
  if(d[4*i+3]<90){clear++;continue}
  if((b-r>33&&b>g+4)||(g-r>16&&g>b-5)||(b-r>19&&g-r>12&&b>110))mask[i]=1
 }
 if(clear>w*h*.56)return p
 for(let start=0;start<w*h;start++){
  if(mask[start]!==1)continue
  let l=0,n=1,x0=w,x1=0,y0=h,y1=0
  q[0]=start;mask[start]=2
  while(l<n){
   const i=q[l++],x=i%w,y=i/w|0
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
   for(const j of [i+1,i-1,i+w,i-w])if(mask[j]===1&&Math.abs(j%w-x)<=1){mask[j]=2;q[n++]=j}
  }
  if(n>Math.max(35,w*h*.0004)&&y0>0&&y1<h-1){
   const score=n*(1-Math.abs((x0+x1)/w-1))*(1-Math.abs((y0+y1)/h-1))
   if(score>best){best=score;chosen=[x0,y0,x1,y1]}
   for(let t=0;t<n;t++)mask[q[t]]=3
  }
 }
 if(best<w*h*.003)return p
 const cy=(chosen[1]+chosen[3])/2
 let a=w,b=h,c=0,e=0
 for(let i=0;i<mask.length;i++){
  const x=i%w,y=i/w|0
  mask[i]=+(mask[i]===3&&Math.abs(y-cy)<h*.315)
  if(mask[i]){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);e=Math.max(e,y)}
 }
 if(c-a<w*.32||e-b<h*.06||a>w*.4||c<w*.6)return p
 return {...p,mask,bounds:[a,b,c-a+1,e-b+1]}
}
export function measureTop(source,up=false){
 const p=shoulderBand(source)
 const [a,,span]=p.bounds
 const result=measure(p,up)
 result.sections=shoulderSections(p,up)
 result.deck=deckProfile(p,up)
 const rear=up?source.bounds[1]+source.bounds[3]-p.bounds[1]-p.bounds[3]:p.bounds[1]-source.bounds[1]
 if(rear>span*.28)result.finReach=Math.min(300,rear/span*390)
 // At a cropped tip the frontal silhouette is a better width reference.
 if(a<=1||a+span>=p.w-1)for(const k of [-1,1])result[k].span=1
 // Limit the influence of a single imperfect view on existing side fits.
 result.body=1+(result.body-1)*.55
 for(const k of [1,-1]){
  const shoulder=result[k]
  if(source.bounds[3]>.85*span)shoulder.depth*=.75
  shoulder.depth=1+(shoulder.depth-1)*.75
  shoulder.sweep*=.65
  // Sample the outer shell separately from the shoulder joint. Remove
  // camera roll by comparing each side to its own end-to-end slope.
  function center(u){
   const col=a+Math.floor(span*((up?-k:k)>0?u:1-u))
   const rows=[]
   for(let j=p.bounds[1];j<p.bounds[1]+p.bounds[3];j++)
    if(p.mask[j*p.w+col])rows.push(j)
   return rows.length?(up?-1:1)*rows[rows.length>>1]:NaN
  }
  const bow=center(.16)-(center(.045)+center(.275))*.5
  shoulder.bow=Number.isFinite(bow)?Math.max(-42,Math.min(42,bow/span*1200)):0
 }
 if(a<=1||a+span>=p.w-1){
  const mean=(result[1].bow+result[-1].bow)/2
  for(const k of [1,-1])result[k].bow=.75*mean+.25*result[k].bow
 }
 return result
}
function measure(p,up){
 if(!up)return overhead(p)
 const [x,y,w,h]=p.bounds
 return overhead({...p,mask:p.mask.slice().reverse(),bounds:[p.w-x-w,p.h-y-h,w,h]})
}

// If a pair of fins projects far beyond the torso, find the shoulder band
// around the widest occupied row before measuring the front-back sections.
export function shoulderBand(p){
 const [x,y,w,h]=p.bounds
 if(h<w*.85)return p
 let peak=0,axis=0
 for(let j=y;j<y+h;j++){
  let n=0
  for(let i=x;i<x+w;i++)n+=p.mask[j*p.w+i]
  if(n>peak){axis=j;peak=n}
 }
 const mask=p.mask.slice(),a=Math.max(y,axis-Math.round(.156*w)),b=Math.min(y+h,axis+Math.round(.156*w))
 mask.fill(0,0,a*p.w);mask.fill(0,b*p.w)
 return {...p,mask,bounds:[x,a,w,b-a]}
}
// Guess from the long central tail or the paired rear fins. For short builds
// a small green sensor in the middle of the chest can provide a second cue.
export function frontUp(p){
 const [x,y,w,h]=p.bounds,mid=x+w/2
 if(h>w*.85)return shoulderBand(p).bounds[1]<y+h*.32
 let top=0,bottom=0,green=0,sum=0
 let widest=0,axis=0
 for(let j=0;j<h;j++){
  let n=0
  for(let i=x;i<x+w;i++)n+=p.mask[(j+y)*p.w+i]
  if(n>widest){widest=n;axis=(j+.5)/h}
 }
 if(widest>.68*w&&axis<.22)return true
 if(widest>.68*w&&axis>.78)return false
 for(let j=0;j<h;j++)for(let i=Math.floor(mid-.13*w);i<mid+.13*w;i++){
  const n=(y+j)*p.w+i
  if(!p.mask[n])continue
  if(Math.abs(i-mid)<.047*w&&j<h*.3)top++
  if(Math.abs(i-mid)<.047*w&&j>h*.7)bottom++
  const d=p.raw.data,k=n*4
  if(d[k+1]>d[k]+24&&d[k+1]>d[k+2]+6){green++;sum+=j}
 }
 if(green>Math.max(10,w*h*.0001))return sum/green<h*.5
 return bottom>top*1.25&&bottom>w*h*.004
}
