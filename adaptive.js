import {atSection,thickness} from './articulation.js'
import {surface} from './surface.js'
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
export const types={auto:'구조 자동 판별',basic:'일반형',round:'둥근 단안형',heavy:'대형 각진 장갑형',curved:'대형 어깨 · 곡면형',orb:'원형 코어형',long:'장거리 포드형'}
export function detect(p,m){
 const [x,y,w,h]=p.bounds
 let pink=0,green=0,cyan=0,high=0,low=0
 for(let j=0;j<h;j+=2)for(let i=0;i<w;i+=2){
  const n=(y+j)*p.w+x+i
  if(!p.mask[n])continue
  const d=p.raw.data,r=d[n*4],g=d[n*4+1],b=d[n*4+2]
  if(Math.abs(i+x-m.x)<h*.11&&j+y<m.neck){
   if(r>132&&r>g+43&&b>g+21)pink++
   if(g>r+4&&g>b+6)green++
  }
  if(Math.abs(i/w-.5)>.31){if(j<h*.35)high++;if(j>h*.5)low++}
  if(j/h>.2&&j/h<.39&&Math.abs(i+x-m.x)<h*.056&&g>r+21&&g>b-5)cyan++
 }
 const aspect=w/h,crown=(m.neck-y)/h
 if(aspect>1&&high>low*.8&&crown<.26)return 'curved'
 if((pink>1&&green>8)||green>h*h*.0013)return 'round'
 if(cyan>h*h*.00015)return 'orb'
 if(aspect<.64&&high>low*1.65&&crown<.21){
  let dark=0,blue=0
  for(let j=Math.floor(.14*h);j<.27*h;j++)for(let i=Math.floor(.35*w);i<.65*w;i++){
   const n=4*((j+y)*p.w+x+i),d=p.raw.data
   if(d[n+2]>d[n]+40)blue++
   else if(Math.max(d[n],d[n+1],d[n+2])<88)dark++
  }
  if(blue>24&&dark>36)return 'orb'
 }
 if(aspect>.66&&crown>.212&&(low>high*2||m.span>.196*h))return 'long'
 if(aspect>.7&&high>low*.85&&crown>.193)return 'heavy'
 return 'basic'
}
export function adapt(views,fit,type,p){
 const parts=views[0],H=p.bounds[3]
 for(const o of parts){
  const {name,shape:s}=o
  if(type==='round'&&['head','chest','cap'].includes(name))s.style=name==='cap'?'free':'round'
  if(type==='orb'&&name==='chest')s.style='orb'
  if(['heavy','long'].includes(type)&&['cap','shin','lower','head','foot'].includes(name))s.style='free'
  if(type==='long'&&name==='chest')s.style='keel'
 }
 const head=parts.find(a=>a.name==='head')?.measure
 const size=head?clamp(Math.round(100*head.height/.155),78,116):100
 const end=parts.filter(o=>o.name==='foot'&&o.measure)
 const stance=end.length===2?clamp(Math.abs(end[0].measure.cx-end[1].measure.cx)*2.65/H,.4,.78):fit.stance
 return {...fit,type,stance,headSize:size,projection:type==='heavy'?127:type==='long'?114:100}
}
export function roof(p,up){
 const shape={box:p.bounds}
 // Colour cleanup can delete a white helmet surrounded by painted armour.
 // Restore enclosed pixels for texture only, leaving measurements untouched.
 const [x,y,w,h]=p.bounds,mask=p.mask.slice()
 for(let j=y;j<y+h;j++){
  let a=x+Math.floor(w*.37),b=x+Math.floor(w*.63)
  while(a<b&&!mask[j*p.w+a])a++
  while(b>a&&!mask[j*p.w+b])b--
  for(let i=a+1;i<b;i++){
   const n=j*p.w+i
   if(mask[n])continue
   let up=j-1,down=j+1
   while(up>=y&&!p.mask[up*p.w+i])up--
   while(down<y+h&&!p.mask[down*p.w+i])down++
   if(up>=y&&down<y+h&&p.raw.data[4*n+3]>128)mask[n]=1
  }
 }
 // The overhead registration map uses exact point samples for colour checks.
 surface(mask,{width:p.w,data:p.raw.data},shape,false,160,false)
 const s=shape.skin
 if(s&&up)new Uint32Array(s.rgba.buffer).reverse()
 return s
}
// A closed stack of horizontal sections. Keep the socket at the origin even
// when one side of the photographed plate flares out past the joint.
export function sculpt(name,k,opt,w,h,d,skins,{point,tri,quad},mode){
 const s=skins[0],head=name==='head',chest=name==='chest',cap=name==='cap',round=mode==='round'
 const steps=18,N=16,sign=k===1?-1:1
 const side=opt.registered?.length?null:skins[2]||skins[6],t=s.template
 function range(a,v){
  const rows=a?.rows||[],j=Math.round(v*(rows.length-1))
  for(let r=0;r<rows.length;r++){const row=rows[j-r]||rows[j+r];if(row)return row}
  return [0,1]
 }
 const anchor=head?h:cap?h*.37:chest?14:name==='foot'?18:0
 if(cap&&opt.shape.pod){w=clamp(opt.shape.pod[0]*910,185,425);h=clamp(opt.shape.pod[1]*890,158,375)}
 const y0=cap&&opt.shape.pod?h-96:anchor
 const depthRows=!opt.registered?.length&&['cap','upper','lower','thigh','shin'].includes(name)?thickness(skins):null
 function ring(v){
  const [l,r]=range(s,v),[a,b]=range(side,v)
  const dome=head?Math.sqrt(Math.max(.04,1-((v-.48)/.49)**2)):1-.32*(2*v-1)**2
  const width=round?dome:clamp(r-l,.085,1)
  const depth=(round?dome:side?clamp(b-a,.19,1):.34+.66*Math.sqrt(width))*(1+.24*(atSection(depthRows,v)-1))
  const dx=round?0:((l+r-1)*.5)*(!!s.flip!==(k===1)?-1:1)*w
  const dz=side&&!round?(a+b-1)*d*(skins[2]?.5:-.5):0
  return Array.from({length:N},(_,i)=>{
   const angle=i*2*Math.PI/N,X=Math.sin(angle),Z=Math.cos(angle)
   const x=(cap&&opt.shape.pod?sign*(w*.5-102):0)+dx+X*w*.52*width,y=y0-v*h,z=dz+Z*d*.54*depth+(chest?d*(.17+.2*Math.sin(v*Math.PI)):0)
   return [x,y,cap?z*(1+.3*(atSection(opt.plan?.sections?.[k],.5+sign*(x-(opt.shape.pod?sign*(w*.5-102):0))/w)-1)):z]
  })
 }
 const rings=Array.from({length:steps+1},(_,i)=>ring(i/steps))
 for(let i=0;i<N;i++){
  const j=(i+1)%N,dir=Math.round((i+.5)/2)%8
  const facing=opt.multi&&opt.registered?.length?(8-dir)%8:dir
  const idx=[facing,(facing+1)%8,(facing+7)%8].find(n=>skins[n])??0
  const rad=idx*Math.PI/4
  function vertex(r,n){
   const p=rings[r][n],v=r/steps
   let u=.5+(p[0]-(cap&&opt.shape.pod?sign*(w*.5-102):0))/w*Math.cos(rad)-p[2]/d*Math.sin(rad)
   if(!idx&&s.flip!==(k===1))u=1-u
   if(!idx&&dir>=3&&dir<=5)u=i<N/2?.94:.06
   return point(p,idx,t?0:u,v)
  }
  for(let q=0;q<steps;q++)quad(vertex(q,i),vertex(q,j),vertex(q+1,j),vertex(q+1,i),.78+.2*Math.cos(i*Math.PI/8)+.12*(1-q/steps))
  for(const q of [0,steps])if(i>0&&i<N-1)tri(vertex(q,0),vertex(q,i),vertex(q,j),q?.54:1)
 }
 // Raised curved visor and a separately modelled optical lens.
 if(!head||!round)return
 const dot=(p,u,v)=>point(p,0,u,v)
 for(let i=-6;i<6;i++){
  const edge=(a,v)=>dot([.54*w*Math.sin(a*.2),h*v,.56*d*Math.cos(a*.2)],t?1/7:.24,.5)
  quad(edge(i,.39),edge(i+1,.39),edge(i+1,.62),edge(i,.62),t?1:.38)
 }
 let best=-Infinity,u=4/7,v=.5
 if(!t)for(let n=0;n<s.W*s.H;n++){
  const c=s.rgba,j=n*4,score=c[j]+c[j+2]*.5-c[j+1]*1.5
  if(score>best){best=score;u=(n%s.W)/s.W;v=Math.floor(n/s.W)/s.H}
 }
 const eye=a=>dot([w*.105*Math.cos(a),h*(.51+.102*Math.sin(a)),d*.57],u,v)
 for(let i=0;i<16;i++)tri(eye(i*Math.PI/8),eye((i+1)*Math.PI/8),dot([0,h*.51,d*.62],u,v),1.3)
}

// Very pale plastic on a light backdrop often retains only panel lines.
// Retry with a weaker threshold, rejecting a flood into the background.
export function paleArmor(p){
 if(!p.cut||!p.refresh)return
 const d=p.raw.data
 let pale=0,n=0
 for(let j=0;j<p.mask.length;j+=11){
  if(!p.mask[j])continue
  n++
  if(Math.min(d[j*4],d[j*4+1],d[j*4+2])>144)pale++
 }
 if(!n||pale/n<.015)return
 const initial=p.bounds,old=p.t
 for(const level of [16,24,31]){
 p.cut(level)
 const next=p.refresh()
 let count=0
 for(let j=0;j<p.mask.length;j+=11)count+=p.mask[j]
 if(count>n*1.07&&count<n*3.2&&next[2]<initial[2]*1.15&&next[3]<initial[3]*1.17){
  p.t=level;p.bounds=next;return
 }
 }
 p.cut(old);p.bounds=p.refresh()
}
