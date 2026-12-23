import {keepProfile} from './profile-cut.js'
import {isolate} from './contour.js'
// Labels painted by the player override the geometric crop.
const ids={head:[1],chest:[2],core:[2],belt:[2],cap:[3,9],upper:[3,9],lower:[4,10],fist:[5,11],thigh:[6,12],shin:[7,13],foot:[8,14],blade:[15,16]}
export function separate(source,rect,name,alpha,w,h){
 const paint=source.linked?.paint,allowed=ids[name],input=alpha.slice()
 const [x,y,r,b]=rect
 const marked=[]
 const cut=source.cutGuide
 if(cut&&(name==='shin'||name==='cap')){
  const [l,t,cw,ch]=cut.cap
  const near=name==='shin'?y<cut.low&&y+b>cut.high&&b<cut.H*.6:
   !source.linked&&Math.abs(x+r/2-l-cw/2)<cw*.45&&Math.abs(y+b/2-t-ch/2)<ch*.45
  if(near)for(let i=0;i<input.length;i++){
   const u=x+(i%w+.5)*r/w,v=y+((i/w|0)+.5)*b/h
   if(!keepProfile(cut,name,u,v))input[i]=0
  }
 }
 if(paint)for(let i=0;i<input.length;i++){
  const col=Math.floor(x+(i%w+.5)*r/w),row=Math.floor(y+((i/w|0)+.5)*b/h)
  const id=paint[row*source.w+col]
  if(!id||!alpha[i])continue
  if(allowed?.includes(id))marked.push(i)
  else input[i]=0
 }
 const mask=isolate(input,w,h)
 // Break narrow connections to protruding objects. Preserve antennae and blades.
 if(!['head','pack','blade','fist'].includes(name)&&Math.min(w,h)>=24){
  const radius=Math.max(1,Math.round(Math.min(w,h)*.032))
  let core=mask.slice()
  for(let k=0;k<radius;k++){
   const next=core.slice()
   for(let i=0;i<core.length;i++)if(core[i]&&
    (!core[i-w]||!core[i+w]||!core[i-1]||!core[i+1]||i%w===0||i%w===w-1))next[i]=0
   core=next
  }
  let grown=isolate(core,w,h)
  for(let k=0;k<=radius;k++){
   const next=grown.slice()
   for(let i=0;i<grown.length;i++)if(mask[i]&&(grown[i-w]||grown[i+w]||(i%w&&grown[i-1])||(i%w!==w-1&&grown[i+1])))next[i]=1
   grown=next
  }
  if(grown.reduce((a,b)=>a+b,0)>mask.reduce((a,b)=>a+b,0)*.55)mask.set(grown)
 }
 for(const i of marked)mask[i]=1
 return mask
}
// Flood only across locally similar, connected pixels. Limit drift from the seed.
export function pickRegion(mask,raw,px,py,tolerance,fill){
 const {data:d,width:w,height:h}=raw,x=Math.floor(px),y=Math.floor(py)
 if(x<0||y<0||x>=w||y>=h)return 0
 const seed=y*w+x
 if(mask[seed]===fill||d[seed*4+3]<40)return 0
 const queue=new Int32Array(w*h)
 let head=0,tail=1
 queue[0]=seed;mask[seed]=fill
 function delta(i,j){
  const a=i*4,b=j*4
  return (d[a]-d[b])**2+(d[a+1]-d[b+1])**2+(d[a+2]-d[b+2])**2
 }
 while(head<tail){
  const i=queue[head++]
  for(const j of [i-w,i+w,i-1,i+1]){
   if(j<0||j>=mask.length||Math.abs(j%w-i%w)>1||mask[j]===fill||d[j*4+3]<40)continue
   if(delta(i,j)>tolerance**2||delta(seed,j)>4*tolerance**2)continue
   mask[j]=fill;queue[tail++]=j
  }
 }
 return tail
}
