// Flood from the outside, crossing small gradients but stopping at panel
// lines. Recover enclosed bright regions only inside the original silhouette.
export function recover(p){
 const {w,h,mask,raw,bounds:[x,y,W,H]}=p,d=raw.data,len=w*h
 const seen=new Uint8Array(len),q=new Int32Array(len)
 let end=0
 function seed(i){if(!mask[i]&&!seen[i]){seen[i]=1;q[end++]=i}}
 for(let i=0;i<w;i++){seed(i);seed(len-i-1)}
 for(let i=0;i<len;i+=w){seed(i);seed(i+w-1)}
 const steps=[1,-1,w,-w]
 for(let j=0;j<end;j++){
  const a=q[j],u=a*4
  for(const step of steps){
   const b=a+step,v=b*4
   if(b<0||b>=len||mask[b]||seen[b]||Math.abs(a%w-b%w)>1)continue
   if(d[v+3]<100||Math.abs(d[u]-d[v])+Math.abs(d[u+1]-d[v+1])+Math.abs(d[u+2]-d[v+2])<25)seed(b)
  }
 }
 let count=0
 for(let i=y*w;i<(y+H)*w;i+=w)for(let j=i+x;j<i+x+W;j++){
  if(mask[j]||seen[j]||d[4*j+3]<128)continue
  let n=1,bright=0,edge=0;q[0]=j;seen[j]=1
  for(let t=0;t<n;t++){
   const a=q[t],u=a*4
   if(Math.min(d[u],d[u+1],d[u+2])>142)bright++
   for(const step of steps){
    const b=a+step
    if(b<0||b>=len||Math.abs(a%w-b%w)>1)continue
    if(mask[b])edge++
    else if(!seen[b]&&d[4*b+3]>=128){q[n++]=b;seen[b]=1}
   }
  }
  if(bright>.5*n&&edge>Math.sqrt(n)*1.15&&n<W*H*.14){
   for(let t=0;t<n;t++)mask[q[t]]=1
   count+=n
  }
 }
 if(count)p.bounds=p.refresh()
 return count
}

// A stroke records the first value of every touched pixel only once.
export function stroke(p,r,paint){
 const edits=[]
 let last
 return {
  move(x,y){
   const [a,b]=last||[x,y],N=Math.max(1,Math.ceil(Math.hypot(a-x,b-y)/r*2))
   for(let i=1;i<=N;i++){
    const u=a+(x-a)*i/N,v=b+(y-b)*i/N
    for(let j=Math.max(0,Math.ceil(v-r));j<=Math.min(p.h-1,v+r);j++){
     const dx=Math.sqrt(Math.max(0,r*r-(j-v)**2))
     for(let k=Math.max(0,Math.ceil(u-dx));k<=Math.min(p.w-1,u+dx);k++){
      const n=j*p.w+k
      if(p.mask[n]===paint||!p.raw.data[n*4+3])continue
      edits.push(n);p.mask[n]=paint
     }
    }
   }
   last=[x,y]
  },
  finish(){
   const points=Uint32Array.from(edits)
   return ()=>{for(const n of points)p.mask[n]=1-paint}
  }
 }
}
export function boxOf(start,end,p){
 const x=i=>Math.max(0,Math.min(p.w,Math.round(i)))
 const y=i=>Math.max(0,Math.min(p.h,Math.round(i)))
 const a=x(start[0]),b=y(start[1]),c=x(end[0]),d=y(end[1])
 return [Math.min(a,c),Math.min(b,d),Math.abs(a-c),Math.abs(b-d)]
}
