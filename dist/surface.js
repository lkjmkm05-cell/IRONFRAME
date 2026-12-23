import {areaColor} from './finish.js'
// Store only the part's pixels, with a nearest-foreground bleed for texture
// filtering at seams. Keep typed arrays so IndexedDB can clone them directly.
export function surface(mask,{data,width},shape,flip=false,limit=160,source=null){
 const [x,y,w,h]=shape.box,s=Math.min(1,limit/Math.max(w,h))
 const W=Math.max(1,Math.round(w*s)),H=Math.max(1,Math.round(h*s))
 const rgba=new Uint8Array(4*W*H),queue=new Int32Array(W*H),rows=[]
 const src=source||{data,width,mask,x:0,y:0,sx:1,sy:1}
 const sample=source!==false&&(W<w||H<h||src.sx>1||src.sy>1)
 const edgeX=i=>src.x+(x+i*w/W)*src.sx
 const edgeY=j=>src.y+(y+j*h/H)*src.sy
 let n=0
 for(let j=0;j<H;j++){
  let a=W,b=-1
  for(let i=0;i<W;i++){
   const t=j*W+i,u=y+Math.floor((j+.5)*h/H),v=x+Math.floor((i+.5)*w/W)
   const p=u*width+v
   if(!mask[p]||!data[p*4+3])continue
   a=Math.min(a,i);b=i
   if(!sample||!areaColor(src,edgeX(i),edgeY(j),edgeX(i+1),edgeY(j+1),rgba,4*t)){
    rgba.set(data.subarray(4*p,4*p+3),4*t)
   }
   rgba[4*t+3]=255;queue[n++]=t
  }
  rows.push(b<0?null:[a/W,(b+1)/W])
 }
 if(!n)return
 for(let i=0;i<n;i++){
  const t=queue[i]
  for(const j of [t-1,t+1,t-W,t+W]){
   if(j<0||j>=W*H||rgba[j*4+3]||Math.abs(t%W-j%W)>1)continue
   rgba.set(rgba.subarray(t*4,t*4+4),j*4);queue[n++]=j
  }
 }
 shape.skin={W,H,rgba,rows,flip}
}
