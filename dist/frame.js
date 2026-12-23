const limit=(v,l,h)=>Math.max(l,Math.min(h,v))
const mean=(a,fallback)=>a.length?a.reduce((x,y)=>x+y,0)/a.length:fallback
// Model space runs from the soles (0) to the neck (-964) at rest.
// Keep the photographed joint positions separate from tight artwork bounds.
export function measureFrame(m,plates=[]){
 const unit=964/(m.floor-m.neck),D=(m.hip-m.neck)*unit
 const leg=limit(890-D,455,605),torso=890-leg
 const samples=(name,f)=>plates.filter(o=>o.name===name&&Number.isFinite(o.measure?.cx)).map(o=>f(o.measure))
 const span=limit(.65*m.span*unit+.35*mean(samples('cap',v=>Math.abs(v.cx-m.x)*unit),m.span*unit),110,204)
 const shoulder=limit(mean(samples('cap',v=>(v.cy-m.neck)*unit+18),0),-22,35)
 const pelvis=limit(mean(samples('thigh',v=>Math.abs(v.cx-m.x)*unit),span*.49),58,110)
 const stance=limit(mean(samples('foot',v=>Math.abs(v.cx-m.x)*unit),pelvis*1.25),76,149)/201.38
 const lengths=(m.wrists||[]).map(v=>Math.hypot(v.v*D-shoulder,Math.abs(v.x-m.x)*unit-span))
 const arm=limit(mean(lengths,D)/2,108,193)
 const elbow=limit(mean(samples('lower',v=>((v.cy-m.neck)*unit-shoulder)/(arm*2)-.25),.46),.4,.56)
 const knee=limit((m.knee-m.hip)*unit/leg,.34,.61)
 return {leg,torso,span,shoulder,pelvis,stance,arm,elbow,knee}
}
// Normalized seam positions along the moving spine, referenced to the neck.
export const bands={chest:[-.07,.50],core:[.415,.773],belt:[.685,1.128]}
export function bandPose(name,torso){
 const [a,b]=bands[name]
 const height=(b-a)*torso
 const pivot={chest:0,core:.5,belt:0}[name]
 return {at:torso*(1-a)-height*pivot,height}
}
// The under-plates are cached per assembly and recoloured on paint changes.
export function frameArtwork(read){
 let last,cache
 return ()=>{
  const colors=['chest','core','belt','cap','upper','thigh'].map(n=>{
   const o=read(n,1)
   return o?.color||o?.shape?.color||'#536374'
  })
  const key=colors.join()
  if(last===key)return cache
  function panel(w,h,base,outline,ribs=[]){
   const c=document.createElement('canvas');c.width=w;c.height=h
   const g=c.getContext('2d'),grad=g.createLinearGradient(0,0,w,0)
   for(const [p,t] of [[0,'#111d24'],[.24,base],[.5,base],[.86,base],[1,'#15232e']])grad.addColorStop(p,t)
   g.beginPath()
   outline.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x*w,y*h))
   g.closePath();g.fillStyle=grad;g.fill();g.clip()
   g.fillStyle='#091a2660';g.fillRect(0,0,w,h)
   for(const y of ribs){
    g.fillStyle='#08121b99';g.fillRect(0,h*y,w,4)
    g.fillStyle='#ffffff44';g.fillRect(0,h*y+4,w,2)
   }
   return c
  }
  const shell=[[.19,0],[.81,0],[1,.16],[.89,.83],[.7,1],[.3,1],[.11,.83],[0,.16]]
  const hub=[[.28,0],[.72,0],[1,.28],[1,.72],[.72,1],[.28,1],[0,.72],[0,.28]]
  cache={
   chest:panel(216,196,colors[0],shell,[.18,.78]),
   core:panel(142,144,colors[1],shell,[.24,.43,.62,.81]),
   belt:panel(184,145,colors[2],shell,[.32]),
   collar:panel(92,98,colors[0],hub,[.31,.52,.73]),
   spar:panel(80,160,colors[3],shell,[.48,.61]),
   arm:panel(62,62,colors[4],hub,[.29,.63]),
   leg:panel(78,78,colors[5],hub,[.29,.63])
  }
  last=key;return cache
 }
}
