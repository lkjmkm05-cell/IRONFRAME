const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))

// Intersect actual triangles with planes in the shoulder band. A tip or
// cutout at one height should not determine where the entire pad sits.
function edge(mesh,y,sign){
 const geo=mesh.geometry,p=geo.attributes.position
 let max=-Infinity
 for(let i=geo.userData.shellStart;i<p.count;i+=3){
  for(let t=0;t<3;t++){
   const a=i+t,b=i+(t+1)%3
   const u=p.getY(a)*mesh.scale.y,v=p.getY(b)*mesh.scale.y
   if((u>y)===(v>y))continue
   const x=p.getX(a)+(p.getX(b)-p.getX(a))*(y-u)/(v-u)
   max=Math.max(max,sign*x*mesh.scale.x)
  }
 }
 return max
}
function edgeWidth(o){
 const geo=o.geometry,p=geo.attributes.position
 let l=Infinity,r=-Infinity
 for(let i=geo.userData.shellStart;i<p.count;i++){
  l=Math.min(l,p.getX(i));r=Math.max(r,p.getX(i))
 }
 return (r-l)*o.scale.x
}
function extents(o){
 const geo=o.geometry,p=geo.attributes.position
 let top=-Infinity,bottom=Infinity,width=0
 for(let j=geo.userData.shellStart;j<p.count;j++){
  const y=p.getY(j)*o.scale.y
  top=Math.max(top,y);bottom=Math.min(bottom,y)
  width=Math.max(width,Math.abs(p.getX(j)*o.scale.x))
 }
 return {top,bottom,width}
}
export function fitUpper(pieces,fit,cfg){
 const gain=clamp((fit.join??0)/100,0,1),{chest,core,belt}=pieces
 const span=fit.span||150,torso=fit.torso||890-(fit.leg||530)
 if(!gain||!chest)return
 const breast=extents(chest)
 if(core&&belt){
  const waist=extents(core),hip=extents(belt)
  const start=clamp(torso+breast.bottom+torso*.08,.51*torso,.78*torso)
  const end=clamp(.285*torso+hip.top-.045*torso,.17*torso,.31*torso)
  const factor=clamp((start-end)/Math.max(1,waist.top-waist.bottom),.74,1.55)
  core.scale.y*=1+gain*(factor-1)
  core.userData.dy+=gain*(.57*torso+waist.top*factor-start)
  // Keep a small recess even on a short spine with a broad abdomen.
  const limit=Math.min(hip.width,breast.width)*.85
  core.scale.x*=1+gain*(clamp(limit/Math.max(1,waist.width),.83,1)-1)
  core.scale.z*=1-.14*gain
 }
 for(const k of [-1,1]){
  const cap=pieces['cap'+k]
  if(!cap)continue
  const opt=cfg['cap'+k],shape=opt.shape
  let rise=0
  if(!shape.borrowed&&!shape.pod&&shape.relativeHeight&&shape.autoFit){
   const height=shape.relativeHeight*964,width=height*shape.autoFit[0]
   const raw=extents(cap)
   const h=(raw.top-raw.bottom)*100/(opt.h||100)
   const plan=fit.plan?.[k]?.span||1
   const w=(edgeWidth(cap)*100/(opt.w||100))/plan
   if(height>h*.5&&height<h*1.8&&width>w*.48&&width<w*1.8){
    cap.scale.x*=1+gain*(clamp(width/w,.84,1.26)-1)
    cap.scale.y*=1+gain*(clamp(height/h,.77,1.32)-1)
    if(Number.isFinite(shape.padY)){
     const mid=(raw.top+raw.bottom)*.5*cap.scale.y/(opt.h||100)*100
     rise=clamp(55-mid-shape.padY,-18,32)
    }
   }
  }
  cap.userData.dy-=gain*rise
  const gaps=[]
  for(const y of [-36,-22,-8,6,20,34]){
   const across=edge(chest,y-55,-k),inside=edge(cap,y-rise*gain,k)
   if(across>0&&Number.isFinite(inside))gaps.push(span-across-inside)
  }
  gaps.sort((a,b)=>a-b)
  const gap=gaps.length>=3?gaps[gaps.length>>1]:0
  const pad=extents(cap)
  // Never shift a pad so far inward that it leaves its own arm socket.
  const shift=clamp(gap+4,-16,Math.min(34,pad.width*.32,span*.18))
  cap.userData.dx+=k*gain*shift
  cap.userData.dy-=gain*clamp(18-pad.top-rise*gain,0,26)
 }
}
