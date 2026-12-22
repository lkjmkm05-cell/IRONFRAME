// Register each crop to the visible part, not to the background margins.
// Rows are sampled once per build. No image processing during animation.
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const median=a=>{a.sort((x,y)=>x-y);return (a[a.length>>1]+a[(a.length-1)>>1])/2}
const count=24
function profile(shape,i){
 const s=shape?.skin
 if(!s?.rows?.length||s.template||shape.borrowed)return
 const good=[],rows=s.rows
 for(let j=0;j<rows.length;j++){
  const r=rows[j]
  if(r&&r[0]>=0&&r[1]<=1&&r[1]-r[0]>.025)good.push(j)
 }
 if(good.length<5)return
 const start=good[0],length=good.at(-1)-start+1
 if(good.length<length*.55)return
 const left=Math.min(...good.map(j=>rows[j][0])),right=Math.max(...good.map(j=>rows[j][1]))
 const aspect=s.W*(right-left)/length
 if(aspect<.08||aspect>4)return
 // Rear camera reverses X. The two side cameras see opposite Z axes.
 const mirror=(i===4||i===6||i===5||i===7)!==!!s.flip
 const samples=Array.from({length:count+1},(_,n)=>{
  const y=start+Math.round(n*(length-1)/count),r=Math.max(1,Math.round(length*.022))
  const lo=[],hi=[]
  for(let j=y-r;j<=y+r;j++){
   const row=rows[j]
   if(!row||!(row[1]>row[0]))continue
   lo.push(row[0]);hi.push(row[1])
  }
  if(!lo.length)return null
  const a=(median(lo)-left)/(right-left)-.5,b=(median(hi)-left)/(right-left)-.5
  return mirror?[-b,-a]:[a,b]
 })
 return {i,aspect,samples}
}
export function registerViews(name,opt){
 const front=profile(opt.shape,0)
 if(!front)return []
 const seen=new Set([opt.shape.skin.rgba]),views=[]
 for(const i of [2,6,4,1,7,3,5]){
  const shape=opt.views?.[i],id=shape?.skin?.rgba
  if(!id||seen.has(id))continue
  const p=profile(shape,i)
  if(!p)continue
  if(['lower','upper','thigh','shin'].includes(name)&&p.aspect>1.85)continue
  const a=shape.relativeHeight,b=opt.shape.relativeHeight
  if(a&&b&&(a/b<.53||a/b>1.72))continue
  if(i===4&&(p.aspect/front.aspect<.42||p.aspect/front.aspect>2.25))continue
  seen.add(id);views.push(p)
 }
 return views
}
// Keep the front silhouette and its holes. Fit side bounds at each height,
// and use the rear camera only for the back half of the shell.
export function fitSections(verts,start,views,amount=1){
 if(!views.length||start>=verts.length||!amount)return
 let top=-Infinity,bottom=Infinity,left=Infinity,right=-Infinity,near=-Infinity,far=Infinity
 for(let j=start;j<verts.length;j+=3){
  left=Math.min(left,verts[j]);right=Math.max(right,verts[j])
  top=Math.max(top,verts[j+1]);bottom=Math.min(bottom,verts[j+1])
  near=Math.max(near,verts[j+2]);far=Math.min(far,verts[j+2])
 }
 const w=right-left,h=top-bottom,d=near-far
 if(Math.min(w,h,d)<.001)return
 const sections=Array.from({length:count+1},(_,n)=>{
  let total=0,center=0,depth=0,shift=0,width=1
  for(const view of views){
   const span=view.samples[n]
   if(!span)continue
   const [l,r]=span,mid=(l+r)*.5,size=r-l
   if(view.i===4){
    shift=clamp(mid*view.aspect*h,-w*.18,w*.18)
    width=clamp(size*view.aspect*h/w,.56,1.28)
    continue
   }
   const diagonal=view.i%2
   const weight=diagonal?.23:1
   // An oblique projection includes the frontal width as well as depth.
   const projected=view.aspect*h
   const estimate=diagonal?Math.sqrt(Math.max(.09*d*d,2*projected**2-w*w)):projected
   const spanDepth=d*(estimate<d?.38+.62*estimate/d:1+.82*Math.tanh((estimate/d-1)/.82))
   depth+=weight*spanDepth*clamp(size,.23,1)
   center+=weight*clamp(mid*spanDepth,-d*.31,d*.31)
   total+=weight
  }
  const gain=Math.min(total,1)*.62
  return [total?gain*center/total:0,total?1+gain*(depth/total/d-1):1,shift,width]
 })
 const cx=(left+right)/2,cz=(near+far)/2
 for(let j=start;j<verts.length;j+=3){
  const u=clamp((top-verts[j+1])/h,0,1)*count,i=Math.min(count-1,Math.floor(u)),f=u-i
  const a=sections[i],b=sections[i+1],mix=k=>a[k]+(b[k]-a[k])*f
  const z=verts[j+2]-cz,back=clamp(-2*z/d,0,1)
  verts[j+2]+=amount*(mix(0)+z*(mix(1)-1))
  verts[j]+=amount*back*.68*(mix(2)+(verts[j]-cx)*(mix(3)-1))
 }
}
