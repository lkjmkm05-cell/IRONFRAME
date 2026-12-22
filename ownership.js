// Each joint competes for pixels around its projected socket. Work in the
// source grid once per edit, never on the animation/render thread.
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const median=a=>a.sort((x,y)=>x-y)[a.length>>1]
export const slotKey=(name,k)=>name+':'+k
export function sockets(m,p){
 const list=[],D=m.hip-m.neck,H=m.floor-m.neck
 const diagonal=!!m.soles,dir=m.index<4?1:-1,back=m.index>=3&&m.index<=5
 function add(name,k,x,y,rx,ry,tilt=0){
  list.push({name,k,x,y,rx,ry,tilt})
 }
 if(m.side){
  const [x,y,w,h]=m.cut.cap
  add('cap',0,x+w/2,y+h/2,w*.55,h*.56)
  return list
 }
 add('head',0,m.x,m.neck-.36*D,.078*H,.31*D)
 add('chest',0,m.x,m.neck+.16*D,.123*H,.27*D)
 add('core',0,m.x,m.neck+.48*D,.082*H,.154*D)
 add('belt',0,m.x,m.neck+.775*D,.134*H,.203*D)
 for(const s of [-1,1]){
  const k=-s*(back?-1:1),near=diagonal&&s===-dir
  const scale=diagonal?(near?1.06:.88):1
  const x=m.x+s*m.span*(diagonal?(near?.84:.65):1.03)
  const wrist=m.wrists[+(s>0)],wy=m.neck+D*wrist.v
  const elbow=x+(wrist.x-x)*.56
  add('cap',k,x,m.neck-.11*D,.077*H*scale,.24*D*scale)
  add('upper',k,(x+elbow)/2,m.neck+.24*D,.046*H*scale,.187*D,(elbow-x)/(.4*D))
  const h=wy-m.neck-.38*D
  add('lower',k,(elbow+wrist.x)/2,wy-h/2,.065*H*scale,.55*h,(wrist.x-elbow)/h)
  add('fist',k,wrist.x,wy+.145*D,.055*H*scale,.168*D)
  const sole=m.soles?.[+(s>0)]??m.floor
  const knee=m.knee-(m.floor-sole)*.48
  const hip=m.hip-.052*D
  const axis=m.x+s*H*(diagonal?.087:.097)
  // Follow the leg when the reference pose has its feet spread apart.
  // The widest nearby foreground run votes for the axis, not a distant blade.
  function legX(at,fallback){
   if(!p||diagonal)return fallback
   const xs=[]
   for(let y=Math.round(at-H*.034);y<=at+H*.034;y+=2){
    let best=.029*H,hit
    for(let x=Math.round(m.x);Math.abs(x-m.x)<H*.31&&x>=0&&x<p.w;x+=s){
     if(!p.mask[y*p.w+x])continue
     const start=x
     while(x>=0&&x<p.w&&p.mask[y*p.w+x]&&Math.abs(x-m.x)<H*.31)x+=s
     const mid=(start+x)/2,score=Math.abs(x-start)-.25*Math.abs(mid-fallback)
     if(score>best&&Math.abs(mid-fallback)<H*.124){best=score;hit=mid}
    }
    if(hit!==undefined)xs.push(hit)
   }
   return xs.length>=3?median(xs):fallback
  }
  add('thigh',k,axis,(hip+knee)/2,.068*H,Math.max(.12*D,(knee-hip)*.55))
  const ankle=sole-.124*H
  const start=legX(knee+(ankle-knee)*.14,axis),end=legX(ankle-(ankle-knee)*.13,start)
  const tilt=clamp((end-start)/Math.max(1,(ankle-knee)*.73),-.48,.48)
  add('shin',k,(start+end)/2,(knee+ankle)/2,H*.091,Math.max(.15*D,(ankle-knee)*.56),tilt)
  add('foot',k,legX(sole-.05*H,axis+(diagonal?dir*.036*H:s*.047*H)),sole-.057*H,.12*H,.08*H)
 }
 return list
}
function sample(p,a){
 const channels=[[],[],[]],d=p.raw.data
 for(let y=Math.max(0,Math.round(a.y-a.ry*.35));y<=Math.min(p.h-1,a.y+a.ry*.35);y+=2)
 for(let x=Math.max(0,Math.round(a.x-a.rx*.32));x<=Math.min(p.w-1,a.x+a.rx*.32);x+=2){
  const i=y*p.w+x
  if(p.mask[i])for(let j=0;j<3;j++)channels[j].push(d[i*4+j])
 }
 return channels[0].length?channels.map(median):null
}
function difference(d,i,c){
 const r=d[i]-c[0],g=d[i+1]-c[1],b=d[i+2]-c[2]
 return Math.min(1,(r*r+g*g+b*b+1.5*((r-g)**2+(b-g)**2))/36000)
}
export function ownership(p,m,refs=new Map()){
 const items=sockets(m,p),n=p.mask.length,d=p.raw.data
 const owner=new Uint8Array(n),cost=new Float32Array(n).fill(1.66)
 for(const [id,a] of items.entries()){
  let local=sample(p,a)
  if(a.name==='cap'&&!local&&!m.side){
   const sign=Math.sign(a.x-m.x)
   outer:for(let y=Math.floor(m.neck);y<m.neck+.23*(m.hip-m.neck);y++){
    for(let delta=0;delta<a.rx;delta++){
     const x=Math.round(a.x+sign*delta)
     if(x<0||x>=p.w||!p.mask[y*p.w+x])continue
     a.x=x;a.y=y+a.ry*.48
     const arm=items.find(o=>o.name==='upper'&&o.k===a.k)
     arm.y=Math.max(arm.y,a.y+a.ry*1.45)
     local=sample(p,a);break outer
    }
   }
  }
  const ref=refs.get(slotKey(a.name,a.k)),rgb=ref?.rgb
  const rx=ref?clamp(ref.width*(m.floor-m.neck)*.5,a.rx*.8,a.rx*1.16):a.rx
  const edge=rx*1.31+Math.abs(a.tilt*a.ry)*1.31
  const l=Math.max(0,Math.floor(a.x-edge)),r=Math.min(p.w,a.x+edge)
  const b=Math.min(p.h,a.y+a.ry*1.31)
  for(let y=Math.max(0,Math.floor(a.y-a.ry*1.31));y<b;y++){
   const v=Math.abs(y-a.y)/a.ry,center=a.x+(y-a.y)*a.tilt
   for(let x=l;x<r;x++){
    const i=y*p.w+x
    if(!p.mask[i])continue
    const u=Math.abs(x-center)/rx
    let score=.72*(u*u+v*v)+.28*Math.max(u*u,v*v)
    if(score>=cost[i])continue
    if(local)score+=.49*difference(d,i*4,local)
    if(rgb)score+=.32*difference(d,i*4,rgb)
    if(score<cost[i]){owner[i]=id+1;cost[i]=score}
   }
  }
 }
 // Smooth uncertain seams along similar colours, keeping high-contrast edges.
 const result=owner.slice()
 for(let i=p.w+1;i<n-p.w-1;i++){
  if(!p.mask[i]||cost[i]<.44||!owner[i]||i%p.w===0||i%p.w===p.w-1)continue
  let best=0,choice=owner[i]
  const votes=[i-1,i+1,i-p.w,i+p.w]
  for(const j of votes){
   if(!owner[j]||owner[j]===owner[i])continue
   let score=0
   for(const k of votes)if(owner[k]){
    const diff=Math.abs(d[4*i]-d[4*k])+Math.abs(d[4*i+1]-d[4*k+1])+Math.abs(d[4*i+2]-d[4*k+2])
    score+=(owner[k]===owner[j]?1:-1)/(1+diff*.06)
   }
   if(score>best+.15){choice=owner[j];best=score}
  }
  result[i]=choice
 }
 return {items,owner:result}
}
