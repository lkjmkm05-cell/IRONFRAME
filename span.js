// Require two broad, high plates with a substantial drop in occupied
// pixels below each. Evaluate each side independently, without mirroring.
export function wings(p,m){
 const [x,y,w,h]=p.bounds,H=m.floor-m.neck
 if(!(H>0&&w>1.12*h&&m.span>0))return
 const out={}
 for(const k of [1,-1]){
  const edge=Math.round(m.x-k*Math.max(m.span*.92,H*.17))
  const a=k===1?x:edge,b=k===1?edge:x+w
  if(b-a<H*.32||a<x||b>x+w)return
  let top=Infinity,peak=0,bottom=0,left=b,right=a,area=0
  for(let j=y;j<Math.min(y+h,m.neck+.26*H);j++){
   let n=0,l=b,r=a
   for(let i=a;i<b;i++)if(p.mask[j*p.w+i]){n++;l=Math.min(l,i);r=i}
   if(peak>H*.28&&n<peak*.25&&j>m.neck-.04*H)break
   if(n<.009*H)continue
   peak=Math.max(peak,n);top=Math.min(top,j);bottom=j;area+=n
   left=Math.min(left,l);right=Math.max(right,r)
  }
  const height=bottom-top+1,width=right-left+1
  if(peak<.29*H||top>m.neck-.05*H||height<.09*H||width<1.42*height||
     bottom>=m.neck+.25*H||area<.026*H*H||area<width*height*.32)return
  out['wing'+k]=[left,top,width,height]
 }
 return out
}
