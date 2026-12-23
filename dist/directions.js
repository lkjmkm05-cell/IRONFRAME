import {profileDraft,profileStart} from './profile.js'
export const directions=['정면','우측 앞','우측','우측 뒤','후면','좌측 뒤','좌측','좌측 앞']
export function setShape(old,index,shape){
 const next={...old}
 if(index===0)next.shape=shape
 else{
  next.views={...old.views}
  if(shape)next.views[index]=shape
  else delete next.views[index]
 }
 if(shape&&next.series==='off')next.series='iris'
 return next
}
export function atView(opt,index){
 return index===0?opt.shape:opt.views?.[index]
}
export function projection(opt,index){
 const direct=atView(opt,index)
 if(index&&direct)return {shape:direct,exact:true,reverse:index<4}
 return {shape:opt.shape,exact:false,reverse:false}
}
// Use the edited skeleton when available. For pure profiles find the vertical mass
// first so weapons and backpack fins don't shift the suggested crop.
export function suggestRegion(p,index,name,left){
 const start=profileStart(index)
 const rig=p.linked||p.autoRig
 if(!rig)return null
 const j=rig.joints,k=start||(left?11:3),h=p.bounds[3]
 const pairs={head:[0,1,.10],chest:[1,2,.13],core:[1,2,.079],cap:[k,k,.093],
 upper:[k,k+1,.059],lower:[k+1,k+2,.064],fist:[k+2,k+3,.045],belt:[2,2,.112],
 thigh:[k+4,k+5,.073],shin:[k+5,k+6,.08],foot:[k+6,k+7,.058]}
 if(!pairs[name])return null
 const [a,b,width]=pairs[name],u=j[a],v=j[b]
 let x=(u[0]+v[0])/2,y=(u[1]+v[1])/2
 let rw=Math.max(width*h,Math.abs(u[0]-v[0])/2+.031*h),rh=a===b?.078*h:Math.abs(u[1]-v[1])/2+.012*h
 if(name==='head'){y=u[1]-.01*h;rh=Math.max(.084*h,Math.abs(u[1]-v[1]))}
 if(name==='chest'){y=u[1]*.7+v[1]*.3;rh=.32*Math.abs(u[1]-v[1])}
 if(name==='core'){y=u[1]*.23+v[1]*.77;rh=.21*Math.abs(u[1]-v[1])}
 const l=Math.max(0,x-rw),t=Math.max(0,y-rh)
 return [l,t,Math.min(p.w,x+rw)-l,Math.min(p.h,y+rh)-t]
}
export function prepare(p,index,linked){
 p.linked=linked&&(!linked.profile||linked.profile===index)&&(!profileStart(index)||linked.profile===index)?linked:null
 p.autoRig=profileStart(index)?profileDraft(p,{joints:Array(19)},index):null
}
// Keep small, resolution-independent paint regions, never the full photograph.
export function panels(mask,raw,shape,flip,outline){
 const [x,y,w,h]=shape.box
 const bins=new Map()
 for(let i=0;i<mask.length;i++){
  if(!mask[i])continue
  const d=raw.data,r=d[i*4],g=d[i*4+1],b=d[i*4+2]
  const hi=Math.max(r,g,b),lo=Math.min(r,g,b)
  const id=hi<70?'dark':hi-lo<Math.max(30,hi*.21)?(hi<154?'gray':'white'):
   Math.round((hi===r?(g-b)/(hi-lo):hi===g?2+(b-r)/(hi-lo):4+(r-g)/(hi-lo))+6)%6
  if(!bins.has(id))bins.set(id,{bits:new Uint8Array(mask.length),rgb:[0,0,0],count:0})
  const item=bins.get(id);item.bits[i]=1;item.count++
  item.rgb[0]+=r;item.rgb[1]+=g;item.rgb[2]+=b
 }
 const sorted=[...bins.values()].sort((a,b)=>b.count-a.count)
 const color=item=>'#'+item.rgb.map(v=>Math.round(v/item.count).toString(16).padStart(2,'0')).join('')
 const result=[]
 for(const item of sorted.slice(1,4)){
  if(item.count<w*h*.028)continue
  const part=outline(item.bits,raw.width,raw.height)
  if(!part)continue
  const [l,t,a,b]=part.box
  const paths=part.paths.slice(0,6).map(loop=>loop.map(([u,v])=>{
   const px=Math.round(((l-x)*1000+u*a)/w)
   return [flip?1000-px:px,Math.round(((t-y)*1000+v*b)/h)]
  }))
  result.push({paths,color:color(item)})
 }
 if(sorted.length)shape.color=color(sorted[0])
 return result
}
