// Recover opaque panels with background-like colours only if sealed from
// the image boundary. This is opt-in since a real cutout can also be sealed.
export function fillEnclosed(mask,rgba,w,h){
 const n=w*h,seen=new Uint8Array(n),queue=new Int32Array(n)
 let end=0,count=0
 function visit(i){
  if(!seen[i]&&!mask[i]){seen[i]=1;queue[end++]=i}
 }
 for(let x=0;x<w;x++){visit(x);visit(n-w+x)}
 for(let y=0;y<n;y+=w){visit(y);visit(y+w-1)}
 for(let i=0;i<end;i++){
  const j=queue[i]
  if(j%w)visit(j-1)
  if(j%w<w-1)visit(j+1)
  if(j>=w)visit(j-w)
  if(j<n-w)visit(j+w)
 }
 for(let i=0;i<n;i++)if(!seen[i]&&!mask[i]&&rgba[i*4+3]>90){mask[i]=1;count++}
 return count
}
