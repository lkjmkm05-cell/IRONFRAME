// The tallest object is often a shoulder pod or the dorsal fairing.
// Read both crops for materials, keeping their outlines out of the face.
export function armorMode(cfg,name){
 if(!['head','chest'].includes(name))return
 const o=cfg[name]
 if(!o?.shape?.skin||o.shape.skin.template)return
 if(!o.form&&o.shape.style==='source')return
 const mode=o.form||cfg.fit?.type
 if(mode==='heavy'||mode==='long')return mode
}
function samples(s){
 const groups={light:[],body:[],trim:[],warm:[],cool:[],dark:[]}
 if(!s)return groups
 const {W,H,rgba:a}=s
 for(let y=0;y<H;y+=Math.max(1,H>>6))for(let x=Math.floor(W*.08);x<W*.92;x+=Math.max(1,W>>6)){
  const j=(y*W+x)*4
  if(a[j+3]<110||s.rows[y]&&(x/W<s.rows[y][0]||x/W>s.rows[y][1]))continue
  const r=a[j],g=a[j+1],b=a[j+2],rgb=[r,g,b],v=Math.max(r,g,b)
  if(r>120&&g>84&&r>b*1.55&&g>b*1.38)groups.trim.push(rgb)
  else if(r>105&&r>g*1.48&&r>b*1.16&&b>g*.67)groups.warm.push(rgb)
  else if(Math.min(...rgb)>139&&v-Math.min(...rgb)<65)groups.light.push(rgb)
  else if(v>48&&v-Math.min(...rgb)>22){
   groups.body.push(rgb)
   if(g>r+46&&b>r+56&&g>92)groups.cool.push(rgb)
  }
  if(v<83)groups.dark.push(rgb)
 }
 return groups
}
const pick=(list,fallback,q=.66)=>list.length<5?fallback:list.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2])[Math.floor(q*list.length)]
export function armorFit(cfg,name,mode){
 const head=name==='head',heavy=mode==='heavy',o=cfg[name],t=cfg.fit?.volume||{}
 const a=samples(cfg.head?.shape?.skin),b=samples(cfg.chest?.shape?.skin)
 const take=(key,fallback,q)=>pick([...a[key],...b[key]],fallback,q)
 const light=take('light',[205,212,225]),dark=take('dark',[34,41,63])
 const trim=take('trim',light,.84),warm=take('warm',null,.8),cool=take('cool',null,.75)
 const accent=warm||trim
 const body=heavy?pick(b.body.filter(([r,g,b])=>b>r+18),light,.42):pick(b.body,dark,.3)
 const shell=heavy?light:cool||pick(a.body,body,.58)
 const split=heavy&&(!warm||warm[0]<165)
 const colors=head?[shell,[17,22,34],trim,heavy?(split?body:warm||body):accent,heavy?trim:(warm||[255,109,145]),heavy?warm||shell:shell,trim,cool||body]:
  [heavy?light:body,dark,trim,accent,heavy?body:shell,cool||body,warm||trim,light]
 for(const [i,value] of [[0,o.color],[4,head&&t.eyeColor]])if(/^#[a-f0-9]{6}$/i.test(value))colors[i]=[1,3,5].map(j=>parseInt(value.slice(j,j+2),16))
 const template={armored:mode,split,crest:!!warm,reach:(warm?92:103),angle:split?128:145,prongs:2,slim:!warm}
 const skin={W:8,H:1,rgba:new Uint8Array(colors.flatMap(rgb=>[...rgb,255])),rows:[[0,1]],template}
 return {...o,color:null,form:mode,sourceSkin:o.shape.skin,shape:{...o.shape,skin}}
}

export function armorGeometry(mode,name,template,h,api,t={}){
 const {point,tri,quad}=api,heavy=mode==='heavy'
 function p(v,c){return point(v,0,c/7,0)}
 // Each cross section wraps around the mounting block, including the back.
 function shell(rows,c){
  const rings=rows.map(([y,w,f,b,x=0])=>[[0,f],[.65,f*.93+b*.07],[1,f*.58+b*.42],[.92,b*.82+f*.18],[.53,b],[-.53,b],[-.92,b*.82+f*.18],[-1,f*.58+b*.42],[-.65,f*.93+b*.07]].map(([u,z])=>[x+w*u,y,z]))
  const n=9
  for(let j=1;j<rings.length;j++)for(let i=0;i<n;i++){
   const k=(i+1)%n,color=typeof c==='function'?c(j,i):c
   quad(...[rings[j-1][i],rings[j][i],rings[j][k],rings[j-1][k]].map(v=>p(v,color)),[.93,.69,.46,.58,.72,.63,.54,.84,1][i]*(j===1?1.19:1))
  }
  for(const row of [rings[0],rings.at(-1)])for(let i=1;i<n-1;i++)tri(...[0,i,i+1].map(k=>p(row[k],typeof c==='function'?c(1,i):c)),1.09)
 }
 if(name==='head'){
  shell([[111,16,10,-35],[94,37,37,-58],[67,49,52,-61],[52,47,46,-58],[19,39,33,-51],[7,24,27,-26]],(j,i)=>(j===3||j===4)&&[0,8].includes(i)?1:0)
  for(const k of [-1,1]){
   shell([[95,4,19,1,k*24],[72,13,36,-16,k*38],[42,12,43,-22,k*41],[11,5,56,8,k*18]],0)
   shell([[63,3,43,28,k*32],[55,12,55,27,k*18],[49,4,53,38,k*9]],1)
   shell([[60,2,49,36,k*29],[54,9,57,38,k*17],[51,3,56,39,k*10]],4)
   shell([[54,5,46,14,k*38],[39,10,54,11,k*32],[6,4,67,27,k*6]],5)
  }
  if(template.crest)shell([[110,8,6,-24],[84,13,44,10],[68,9,59,35]],3)
  shell([[113,8,11,-31],[90,10,43,8],[66,8,60,30],[48,3,59,35]],template.crest?3:0)
  shell([[47,9,55,21],[32,14,65,16],[4,4,69,23]],0)
  if(!template.crest)shell([[52,4,62,48],[47,5,63,48],[43,3,61,48]],4)
  return
 }
 const y=v=>14-v*(h+18),tip=(heavy?174:156)*(t.prow??100)/100
 shell([[y(0),93,58,-64],[y(.16),120,86,-77],[y(.46),124,88,-74],[y(.82),91,61,-58],[y(1),65,56,-44]],(j,i)=>i===4||j===4?1:4)
 for(const k of [-1,1]){
  const x=k*(heavy?84:78)
  shell([[y(.01),24,53,-32,x],[y(.17),44,97,-33,x],[y(.44),39,108,1,x],[y(.78),19,81,9,k*65]],heavy?4:0)
  shell([[y(.13),19,104,45,k*85],[y(.24),39,115,35,k*85],[y(.37),36,110,61,k*85]],heavy?0:4)
  shell([[y(.36),32,112,77,k*85],[y(.48),31,111,71,k*85],[y(.56),24,100,69,k*85]],1)
  for(const v of [.39,.465])shell([[y(v),26,115,93,k*85],[y(v+.031),25,114,91,k*85]],2)
  if(heavy)shell([[y(.04),7,85,38,k*42],[y(.29),15,132,80,k*51],[y(.64),8,145,92,k*41],[y(.85),4,120,63,k*35]],template.split?0:2)
 }
 const width=heavy?47:34
 shell([[y(.025),width*.62,77,28],[y(.29),width,tip*.83,40],[y(.51),width*.93,tip,46],[y(.79),width*.64,tip*.97,54],[y(heavy?1.04:1.22),width*.24,tip*(heavy?.86:.87),62]],(j,i)=>j===4&&heavy?4:0)
 shell([[y(.29),13,tip*.86,91],[y(.51),16,tip+5,91],[y(.77),9,tip*.93,75]],heavy?(template.split?1:3):0)
 if(!heavy&&!template.crest)shell([[y(.35),9,tip*.94,97],[y(.49),7,tip+8,93],[y(.55),5,tip+5,88]],2)
}
