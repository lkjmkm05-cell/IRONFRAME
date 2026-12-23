import {brush} from './contour.js'
export const mounts={wing1:'왼쪽 날개','wing-1':'오른쪽 날개',fist1:'왼손 무기','fist-1':'오른손 무기',lower1:'왼팔', 'lower-1':'오른팔',cap1:'왼쪽 어깨','cap-1':'오른쪽 어깨',back1:'등 왼쪽','back-1':'등 오른쪽',chest:'등 중앙'}

// Stay inside connected foreground. Limit both the local colour jump and
// total drift from the seed so gradients cannot carry a fill across the kit.
export function grow(p,[x,y],tolerance,out){
 const {w,h,mask,raw:{data:d}}=p
 x=Math.floor(x);y=Math.floor(y)
 const start=x+y*w
 if(x<0||x>=w||y<0||y>=h||!mask[start])return 0
 const seen=new Uint8Array(mask.length),queue=new Int32Array(mask.length)
 let n=1,added=0
 queue[0]=start;seen[start]=1
 const local=tolerance*tolerance,span=local*3
 function diff(a,b){
  a*=4;b*=4
  return (d[a]-d[b])**2+(d[a+1]-d[b+1])**2+(d[a+2]-d[b+2])**2
 }
 function visit(a,b){
  if(!mask[b]||seen[b]||diff(a,b)>local||diff(start,b)>span)return
  seen[b]=1;queue[n++]=b
 }
 for(let i=0;i<n;i++){
  const j=queue[i]
  if(!out[j])added++
  out[j]=1
  if(j%w)visit(j,j-1)
  if(j%w<w-1)visit(j,j+1)
  if(j>=w)visit(j,j-w)
  if(j<mask.length-w)visit(j,j+w)
 }
 return added
}

export function regionBounds(bits,w){
 let l=w,r=-1,t=Infinity,b=-1
 for(let i=0;i<bits.length;i++)if(bits[i]){
  const x=i%w,y=i/w|0
  l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=y
 }
 return r<0?null:[l,t,r-l+1,b-t+1]
}
export function editRegion(entry,key,at,action,radius,tolerance){
 const {p,regions={}}=entry
 const bits=regions[key]?.slice()||new Uint8Array(p.mask.length)
 let prev=at
 if(action==='grow')grow(p,at,tolerance,bits)
 function move(point){
  if(action!=='grow')brush(bits,p.w,p.h,prev,point,radius,action==='add'?1:0)
  prev=point
 }
 function finish(){
  for(let i=0;i<bits.length;i++)if(!p.mask[i])bits[i]=0
  const updated={...regions}
  if(regionBounds(bits,p.w))updated[key]=bits
  else delete updated[key]
  return updated
 }
 return {bits,move,finish}
}
