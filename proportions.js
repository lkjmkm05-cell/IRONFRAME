// Match shell widths in the same neck-to-floor coordinate system as measureFrame.
// Never include the internal connector or apply manual part scaling twice.
const targets=new Set(['upper','lower','fist','core','belt','thigh','shin','foot'])
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
export function measuredWidth(name,shape){
 if(!targets.has(name)||!shape||shape.borrowed||shape.skin?.template)return
 const width=964*shape.relativeHeight*shape.autoFit?.[0]
 if(!Number.isFinite(width)||width<24||width>415)return
 const rows=shape.skin?.rows
 if(!rows||rows.length<6)return
 const spans=rows.filter(Boolean).map(([a,b])=>b-a).sort((a,b)=>a-b)
 if(spans.length<rows.length*.55||spans[Math.floor(spans.length*.7)]<.42)return
 return width
}
export function matchWidth(name,opt,mesh,amount){
 if(!(amount>0))return
 const target=measuredWidth(name,opt.shape)
 if(!target)return
 const geo=mesh.geometry,p=geo.attributes.position
 let lo=Infinity,hi=-Infinity
 for(let i=geo.userData.shellStart;i<p.count;i++){
  const x=p.getX(i);lo=Math.min(lo,x);hi=Math.max(hi,x)
 }
 const current=(hi-lo)*mesh.scale.x*100/(opt.w||100)
 if(!(current>0))return
 const ratio=target/current
 if(ratio<.48||ratio>1.85)return
 const factor=clamp(ratio,.78,1.26)
 mesh.scale.x*=1+(factor-1)*clamp(amount/100,0,1)
}
// The old stance estimate used full image height, including antennae and packs.
export function photoFrame(frame,m,plates){
 const feet=plates.filter(o=>o.name==='foot'&&!o.shape.borrowed&&Number.isFinite(o.measure?.cx))
 const H=m.floor-m.neck
 for(const o of plates){
  if(o.name==='cap'&&H>0&&Number.isFinite(o.measure?.cy))o.shape.padY=964*(o.measure.cy-m.neck)/H
 }
 if(feet.length===2&&H>0){
  const [a,b]=feet.map(o=>o.measure.cx-m.x)
  if(a*b<0)frame.stance=clamp(Math.abs(a-b)*964/H/402.76,.38,.78)
 }
 if(plates.some(o=>measuredWidth(o.name,o.shape)))frame.fidelity=85
 return frame
}
