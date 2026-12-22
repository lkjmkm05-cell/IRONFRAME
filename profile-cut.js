// Work in source pixels, before cropping. The far boot may be connected
// to the visible leg, so connected components alone cannot remove it.
export function profileCut(p,m){
 const H=m.floor-m.neck,dir=m.index===2?1:-1
 const lines=[],x=Math.round(m.x)
 for(let y=Math.round(m.floor-.32*H);y<m.floor-.177*H;y++){
  let end=0
  for(let u=0;u<.18*H;u++){
   const col=x+dir*u
   if(col<0||col>=p.w)break
   if(p.mask[y*p.w+col])end=u
   else if(u-end>.013*H)break
  }
  if(end>H*.019)lines.push(end)
 }
 lines.sort((a,b)=>a-b)
 const limit=lines[Math.floor(lines.length*.18)]
 const boot=lines.length>.06*H&&lines[Math.floor(lines.length*.9)]-limit>.037*H
 // At the shoulder the front/back body panels flank the arm socket.
 const cx=m.x-dir*.037*H
 return {dir,x,H,edge:boot?limit+.006*H:Infinity,low:m.floor-.17*H,high:m.floor-.32*H,
  cap:[cx-.071*H,m.neck-.052*H,.142*H,.127*H]}
}
export function keepProfile(cut,name,x,y){
 if(name==='shin'&&y>=cut.high&&y<cut.low){
  const flare=Math.max(0,cut.high+.046*cut.H-y)*.48
  return (x-cut.x)*cut.dir<=cut.edge+flare
 }
 if(name==='cap'){
  const [l,t,w,h]=cut.cap
  return x>=l&&x<=l+w&&y>=t&&y<=t+h
 }
 return true
}

// In a tall shoulder profile the first central run belongs to a fin.
// Use the visible shoulder hub and the foreground arm's local axis instead.
export function profileArm(m,x,y){
 const [l,t,w,h]=m.cut.cap,D=m.hip-m.neck,dir=m.cut.dir
 const hub=l+w/2,elbow=m.neck+.48*D,wrist=m.neck+m.wrists[0].v*D
 const along=dir*(x-hub)
 if(y<t+h*.96)return null
 if(y<elbow-.045*D)return Math.abs(along)<.125*D?'upper':null
 const dx=along-.395*(y-elbow)
 const v=(y-elbow)+dx*.29
 if(v<0)return Math.abs(along)<.125*D?'upper':null
 if(v<wrist-elbow)return Math.abs(dx)<D*.16?'lower':null
 if(v<wrist-elbow+.235*D&&Math.abs(dx)<D*.118)return 'fist'
 return null
}
export function alignProfile(m){
 const [l,t,w,h]=m.cut.cap,hub=t+h*.5
 const H=m.floor-hub
 const neck=hub+.07*H,hip=hub+.412*H
 return {...m,neck,hip,knee:hub+.64*H,trackArm:true,
  wrists:[{x:l+w/2+m.cut.dir*.065*H,v:.983}]}
}

export function forAssembly(m,front){
 return front?.wide&&m?.side&&m.cut&&!m.adjusted&&!m.trackArm?alignProfile(m):m
}
