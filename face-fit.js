import {crown} from './torso.js'
// Restrict colour measurements to the helmet. The lower corners of a
// full-body crop commonly contain the shoulder tips and chest vents.
export function fitFace(s,mode,tune={}){
 const mono=mode==='round',{W,H,rgba,template}=s
 function sample(left,right,top,bottom,accept,fall,q=.6){
  const list=[]
  for(let y=Math.floor(top*H);y<bottom*H;y++)for(let x=Math.floor(left*W);x<right*W;x++){
   const j=(y*W+x)*4
   if(rgba[j+3]<100)continue
   const rgb=[rgba[j],rgba[j+1],rgba[j+2]]
   if(accept(...rgb))list.push(rgb)
  }
  if(list.length<Math.max(2,W*H*.0007))return fall
  list.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2])
  return list[Math.floor(q*list.length)]
 }
 const pale=(r,g,b)=>Math.min(r,g,b)>139&&Math.max(r,g,b)-Math.min(r,g,b)<65
 const red=(r,g,b)=>r>83&&r>g*1.55&&r>b*1.22
 const white=sample(.25,.75,.12,.57,pale,null)
 const chin=sample(.26,.74,.51,.92,red,null,.82)
 const green=sample(.24,.76,.09,.62,(r,g,b)=>g>r*1.25&&g>b*.93&&g>68,null)
 const gold=sample(.16,.84,0,.41,(r,g,b)=>r>155&&g>105&&g>b*1.55&&r>b*1.65,null)
 if(!mono&&!template&&mode!=='angular'&&!(white&&(chin||green||gold)))return
 const dome=sample(.21,.79,.1,.36,(r,g,b)=>Math.max(r,g,b)>48,[131,145,157],.48)
 const shell=mono?dome:white||dome
 const eye=mono?sample(.21,.79,.3,.7,(r,g,b)=>r>135&&r-g>38&&b-g>16,[248,84,145],.85):
  sample(.23,.77,.33,.67,(r,g,b)=>g>99&&(g>r*1.35&&g>=b*.86||r>160&&g>b*1.6),green||[82,213,182])
 const gem=sample(.37,.63,.19,.56,red,null)
 const accent=green||sample(.38,.62,.06,.42,(r,g,b)=>b>r*1.4&&b>84,[63,96,127])
 const colors=[shell,[20,25,38],gold||shell,gem||shell,eye,chin||shell,gold||shell,accent]
 if(!template&&!mono&&green)colors[4]=green.map(c=>Math.min(255,Math.round(c*Math.max(1,194/green[1]))))
 if(template)for(let i=0;i<8;i++)colors[i]=Array.from(rgba.slice(i*4,i*4+3))
 if(/^#[0-9a-f]{6}$/i.test(tune.eyeColor))colors[4]=[1,3,5].map(i=>parseInt(tune.eyeColor.slice(i,i+2),16))
 if(/^#[0-9a-f]{6}$/i.test(tune.shellColor))colors[0]=[1,3,5].map(i=>parseInt(tune.shellColor.slice(i,i+2),16))
 const features={angle:gold?141:128,reach:gold?96:92,prongs:2,slim:!chin,...template}
 features.reach*=((tune.antenna??100)/100)
 return {W:8,H:1,rgba:new Uint8Array(colors.flatMap(rgb=>[...rgb,255])),rows:[[0,1]],template:features}
}
export function monoHelmet({point,quad,tri},tune={}){
 const v=(xyz,c,l)=>[...point(xyz,0,c/7,.5),l]
 // Lathed shells meet a recessed wraparound track above the jaw.
 function turn(rows,c){
  const n=36
  const rings=rows.map(([y,w,d,z,shade])=>Array.from({length:n},(_,i)=>{
   const a=i*2*Math.PI/n,x=Math.sin(a),f=Math.cos(a)
   return v([x*w,y,z+d*f],c,shade*(.6+.4*Math.max(0,f*.82-x*.57)+.22*Math.pow(Math.max(0,f*.96-x*.28),15)))
  }))
  for(let j=1;j<rings.length;j++)for(let i=0;i<n;i++){
   const k=(i+1)%n
   quad(rings[j-1][i],rings[j][i],rings[j][k],rings[j-1][k])
  }
  for(const r of [rings[0],rings.at(-1)])for(let i=1;i<n-1;i++)tri(r[0],r[i],r[i+1])
 }
 turn([[128,6,7,-5,1.28],[125,24,25,-5,1.35],[116,40,43,-5,1.19],[103,53,55,-5,1],[88,60,63,-5,.84],[80,61,65,-5,.8],[77,61,65,-5,.53],[76,53,56,-5,.34]],0)
 turn([[79,55,58,-5,.66],[68,56,59,-5,1.9],[48,55,58,-5,.52]],1)
 turn([[53,61,65,-3,1.12],[48,62,68,-2,1],[37,59,69,0,.88],[27,50,61,0,.68],[20,32,47,3,.39]],0)
 const angle=(tune.lensOffset??0)*Math.PI/180
 function lens(r,z,a,c,l){
  const x=r*Math.cos(a),y=r*Math.sin(a)
  return v([x*Math.cos(angle)+z*Math.sin(angle),65+y,z*Math.cos(angle)-x*Math.sin(angle)],c,l)
 }
 const size=(tune.lensSize??100)/100
 const bands=[[12,50,1,.54],[12,57,1,2],[10,59,1,3],[9,59,4,.64],[7,61,4,1],[3,62,4,1.7],[0,62.5,4,2]]
 for(let j=1;j<bands.length;j++)for(let i=0;i<24;i++){
  const p=(k,t)=>lens(bands[k][0]*size,bands[k][1],t*Math.PI/12,bands[j][2],bands[k][3])
  quad(p(j-1,i),p(j-1,i+1),p(j,i+1),p(j,i))
 }
 for(const k of [-1,1]){
  // Segment the flexible pipe along the cheek, terminating inside the ear.
  const pipe=(t,n,r)=>{
   const a=t*1.71,b=n*Math.PI/6
   return v([k*(17+(49+r*Math.cos(b))*Math.sin(a)),42+5*t+11*t*t+r*Math.sin(b),(68+r*Math.cos(b))*Math.cos(a)],0,.63+.32*Math.sin(b))
  }
  if(tune.pipes)for(let j=0;j<8;j++)for(let n=0;n<12;n++){
   const a=j/8,b=(j+1)/8
   for(const [l,r,u,w] of [[a,a+.014,8,10],[a+.014,b-.014,10,10],[b-.014,b,10,8]])
    quad(pipe(l,n,u),pipe(l,n+1,u),pipe(r,n+1,w),pipe(r,n,w),u===w?1:.44)
  }
  function plate(poly,z,c,depth){
   const ring=(off,l)=>poly.map(([x,y])=>v([x*k,y,z-.6*x+off],c,l))
   const a=ring(0,1),b=ring(-depth,.41)
   for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length
    quad(a[i],a[j],b[j],b[i])
    if(i&&j)tri(a[0],a[i],a[j])
   }
  }
  plate([[0,50],[38,49],[45,31],[18,12],[0,14]],77,0,30)
  plate([[0,38],[17,37],[15,19],[0,19]],79,1,5)
  for(const y of [23,28,33])plate([[0,y+2],[14,y+2],[14,y],[0,y]],80,0,5)
  plate([[49,83],[62,86],[63,38],[50,33]],47,0,48)
  plate([[54,78],[60,79],[60,48],[54,46]],49,1,5)
 }
}

export function faceMode(opt){
 return opt?.form||opt?.shape?.style||(opt?.shape?.skin?.template?.mono?'round':'')
}
export function fittedFace(opt,tune){
 const mode=faceMode(opt),s=opt?.shape?.skin
 if(!s||mode==='free'||mode==='basic')return
 const palette=fitFace(s,mode,tune)
 if(palette&&!s.template&&mode!=='round'&&opt.shape.paths?.[0]?.length){
  const {tips,top}=crown(opt.shape)
  if(tips.every(Boolean)){
   const span=tips[1][0]-tips[0][0]
   const rise=top-Math.min(tips[0][1],tips[1][1])
   palette.template.reach*=.7+.4*span
   palette.template.angle=Math.max(115,Math.min(154,112+rise*137))
  }
 }
 return palette
}
