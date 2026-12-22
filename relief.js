import {outline} from './contour.js'
// Recover a tight silhouette even for v29 saves, where edge pixels
// have already been extended into the transparent texture margin.
export function layers(shape,k,head){
 const W=144,H=144
 const masks=new Map()
 const loop=shape.paths[0].map(([x,y])=>[(k===1?1000-x:x)*W/1000,y*H/1000])
 for(let y=0;y<H;y++){
  const hits=[],v=(y+.5)/H
  for(let j=0;j<loop.length;j++){
   const [a,b]=loop[j],[c,d]=loop[(j+1)%loop.length]
   if((b>y+.5)!==(d>y+.5))hits.push(a+(c-a)*(y+.5-b)/(d-b))
  }
  hits.sort((a,b)=>a-b)
  for(let j=1;j<hits.length;j+=2){
   const l=hits[j-1],r=hits[j]
   for(let x=Math.max(0,Math.round(l));x<Math.min(W,Math.round(r));x++){
    const u=(x+.5)/W,out=k===1?1-u:u
    let tag
    if(head){
     const thin=(r-l)<W*.18&&v<.56
     tag=thin||v<.54&&Math.abs(u-.5)>.34?'antenna':'face'
    }else{
     const seam=.51+.15*(v-.5)
     tag=out<seam?'guard':v<.41+.12*(.8-out)?'wing':'nozzle'
    }
    if(!masks.has(tag))masks.set(tag,new Uint8Array(W*H))
    masks.get(tag)[y*W+x]=1
   }
  }
 }
 const result=[]
 for(const [tag,mask] of masks){
  const traced=outline(mask,W,H)
  if(!traced)continue
  const [l,t,w,h]=traced.box
  for(const part of traced.paths.slice(0,5)){
   const points=part.map(([x,y])=>[(l+w*x/1000)/W,(t+h*y/1000)/H])
   const area=points.reduce((sum,[x,y],j)=>{const [a,b]=points[(j+1)%points.length];return sum+x*b-y*a},0)
   if(area>.001)result.push({tag,points})
  }
 }
 return result
}
