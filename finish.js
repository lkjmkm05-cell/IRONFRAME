// Integrate the original camera footprint, even when a coarser grid was
// used to trace the plate. Adjacent parts and the backdrop have zero weight.
export function areaColor(src,ax,ay,bx,by,out,t){
 const {data,width,mask,id}=src
 let r=0,g=0,b=0,sum=0
 for(let y=Math.floor(ay);y<by;y++){
  const dy=Math.min(y+1,by)-Math.max(y,ay)
  for(let x=Math.floor(ax);x<bx;x++){
   const i=y*width+x,j=4*i
   if((id==null?!mask[i]:mask[i]!==id)||!data[j+3])continue
   const weight=dy*(Math.min(x+1,bx)-Math.max(x,ax))*data[j+3]
   r+=data[j]*weight;g+=data[j+1]*weight;b+=data[j+2]*weight;sum+=weight
  }
 }
 if(!sum)return false
 out[t]=Math.round(r/sum);out[t+1]=Math.round(g/sum);out[t+2]=Math.round(b/sum)
 return true
}

// Only reinforce a narrow ridge or groove with a similar neighbour along
// its length. Ignore flat paint, broad light gradients and isolated specks.
export function finish(s,dest,stride,start,strength){
 const {rgba,W,H}=s
 if(!strength||s.template||W<3||H<3)return
 const gain=Math.min(100,Math.max(0,strength))*.005
 const luma=new Uint8Array(W*H)
 for(let i=0;i<luma.length;i++){
  const j=i*4
  luma[i]=(54*rgba[j]+183*rgba[j+1]+19*rgba[j+2])>>8
 }
 const axes=[1,W,W-1,W+1]
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
  const i=y*W+x,c=luma[i]
  let best=0
  for(let k=0;k<4;k++){
   const d=axes[k],a=c-luma[i-d],b=c-luma[i+d]
   if(a*b<=0)continue
   const contrast=Math.min(Math.abs(a),Math.abs(b))
   if(contrast<10)continue
   const along=axes[k^1]
   const noise=Math.max(Math.abs(c-luma[i-along]),Math.abs(c-luma[i+along]))
   const score=contrast-8-noise*1.25
   if(score>Math.abs(best))best=Math.sign(a)*score
  }
  if(!best)continue
  const j=4*((start+y)*stride+x)
  const delta=Math.round(Math.max(-48,Math.min(48,best))*gain)
  for(let ch=0;ch<3;ch++)dest[j+ch]=Math.max(0,Math.min(255,rgba[4*i+ch]+delta))
 }
}
