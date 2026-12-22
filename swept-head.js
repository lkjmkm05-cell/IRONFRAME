// Palette from the crown, brow and optical port. Never stretch a front
// photo over the swept fin or repeat the chin on the collar.
export function headPaint(s,tune={},tint){
 const {W,H,rgba}=s
 function median(x0,x1,y0,y1,filter,fallback){
  const rows=[]
  for(let y=Math.floor(y0*H);y<y1*H;y++)for(let x=Math.floor(x0*W);x<x1*W;x++){
   const j=4*(y*W+x),rgb=Array.from(rgba.subarray(j,j+3))
   if(rgba[j+3]>96&&filter(...rgb))rows.push(rgb)
  }
  return rows.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2])[Math.floor(rows.length*.68)]||fallback
 }
 const shell=median(.25,.75,.1,.45,(r,g,b)=>r+g+b>205,[89,176,206])
 // Compare chromaticity so a shadow on the shell cannot become a stripe.
 const peak=a=>Math.max(1,...a)
 function contrast(...rgb){
  return Math.max(...rgb.map((v,i)=>Math.abs(v/peak(rgb)-shell[i]/peak(shell))))
 }
 function expose(rgb,target){
  const gain=Math.min(3.3,Math.max(1,target/peak(rgb)))
  return rgb.map(v=>Math.min(255,v*gain))
 }
 const brow=median(.07,.93,.39,.64,(...a)=>peak(a)>65&&contrast(...a)>.48&&peak(a)-Math.min(...a)>36,shell)
 // The narrow rim is often only a few pixels across. Remove shell spill
 // only when a red band borders a blue or cyan helmet.
 const rim=brow[0]>brow[2]&&shell[2]>shell[0]*1.5?
  brow.map((v,i)=>Math.max(0,v-.21*shell[i])):brow
 const lens=median(.4,.6,.31,.43,(...a)=>peak(a)>15&&peak(a)<145&&peak(a)-Math.min(...a)>12,[16,94,105])
 const eye=median(.17,.83,.63,.76,(...a)=>peak(a)>158&&contrast(...a)>.45&&peak(a)-Math.min(...a)>65,[246,173,90])
 const paint=(key,rgb)=>/^#[0-9a-f]{6}$/i.test(tune[key])?[1,3,5].map(i=>parseInt(tune[key].slice(i,i+2),16)):rgb
 const colors=[/^#[0-9a-f]{6}$/i.test(tint)?[1,3,5].map(i=>parseInt(tint.slice(i,i+2),16)):shell,paint('browColor',brow===shell?shell:expose(rim,222)),[12,15,31],paint('portColor',expose(lens,169)),paint('eyeColor',expose(eye,248)),[33,39,57]]
 return {W:colors.length,H:1,rgba:new Uint8Array(colors.flatMap(c=>[...c,255]))}
}
export function collar(s){
 const {W,H}=s,rgba=s.rgba.slice()
 const ribColor=[0,1,2].map(i=>{
  const samples=[]
  for(const x of [.14,.18,.82,.86])for(const y of [.06,.11,.16])
   samples.push(rgba[4*(Math.floor(y*H)*W+Math.floor(x*W))+i])
  return samples.sort((a,b)=>a-b)[6]
 })
 for(let y=0;y<H*.55;y++)for(let x=0;x<W;x++){
  const u=x/W-.5,v=y/H
  if(Math.abs(u)>.244-.26*v)continue
  const rib=Math.cos(u*30*Math.PI)
  const f=v<.34?.22:.23+.54*Math.max(0,rib)**.55
  const j=4*(y*W+x)
  rgba.set([...ribColor.map(c=>c*f),255],j)
 }
 return {...s,rgba}
}
export function sweptHead(opt,{point,quad,tri}){
 const tune=opt.volume||{}
 const width=(tune.maskWidth??100)/100
 const p=([x,y,z,shade=1],c)=>[...point([x*width,y-20,z-7],9,c/5,0),shade]
 function strip(rows,c,light){
  for(let j=1;j<rows.length;j++)for(let i=0;i<rows[j].length;i++){
   const n=(i+1)%rows[j].length
   quad(...[rows[j-1][i],rows[j][i],rows[j][n],rows[j-1][n]].map(v=>p(v,c)),light(i,j))
  }
  for(const row of [rows[0],rows.at(-1)])for(let i=1;i<row.length-1;i++)tri(p(row[0],c),p(row[i],c),p(row[i+1],c),.76)
 }
 // Cross sections run from the beak back to the tip of the crest.
 function sweep(sections,c){
  const rings=[]
  for(let j=0;j<sections.length;j++){
   const A=sections[Math.max(0,j-1)],B=sections[j],C=sections[Math.min(j+1,sections.length-1)],D=sections[Math.min(j+2,sections.length-1)]
   for(const t of j===sections.length-1?[0]:[0,.5]){
    const [z,y,w,h]=B.map((b,i)=>b+.5*t*(C[i]-A[i]+t*(2*A[i]-5*b+4*C[i]-D[i]+t*(3*(b-C[i])+D[i]-A[i]))))
    rings.push(Array.from({length:24},(_,i)=>{
     const a=i*Math.PI/12,x=Math.sin(a),up=Math.cos(a)
     const light=Math.max(0,up*.88-x*.46)
     const gloss=Math.exp(-((x+.32)**2*16+((z-33)/54)**2))
     return [w*x,y+h*up,z,.32+.57*light+.74*gloss*Math.max(0,up)]
    }))
   }
  }
  strip(rings,c,()=>1)
 }
 const length=Math.max(180,(opt.crest||345)*(tune.finLength??100)/100)
 sweep([[87,17,18,10],[66,21,40,20],[39,17,54,30],[7,10,60,38],[-36,11,49,31],[-81,15,33,23],[-121,19,24,15],[-length*.69,24,16,11],[-length*.94,20,9,7],[-length,14,4,3]],0)
 sweep([[87,-9,24,17],[63,-11,45,20],[20,-16,53,25],[-25,-12,39,23]],2)
 sweep([[132,-57,3,2],[114,-51,12,6],[96,-36,21,12],[76,-24,29,12],[54,-24,44,14],[26,-25,49,14],[-21,-23,40,11]],0)
 // Cheek armour and pitched brow with dark recessed eye slits.
 for(const side of [-1,1]){
  function panel(sections,c){
   strip(sections.map(([x,y,z,h,d])=>{
    const f=1-.53*(x/61)**2-.12*side*x/61
    return [[side*x,y,z,f*1.38],[side*x,y-h,z,f*.69],[side*x,y-h,z-d,f],[side*x,y,z-d,f]]
   }),c,i=>[1,.35,.4,1.24][i])
  }
  panel([[0,22,102,24,21],[11,23,98,16,24],[31,27,85,12,28],[45,30,72,25,28],[57,32,48,12,18],[61,32,33,4,10]],1)
  panel([[0,1,96,20,22],[17,9,92,19,24],[33,14,82,15,25],[45,10,67,19,22],[55,16,48,26,20]],2)
  panel([[6,-2,96,1,5],[23,6,91,3,5],[34,9,83,1,5]],4)
  panel([[0,-14,99,25,20],[20,-5,94,26,18],[34,2,84,24,24],[49,-4,61,30,26],[56,2,36,40,35],[50,4,0,32,23]],0)
 }
 strip([ [37,14,65,2],[46,16,60,0],[67,10,49,11] ].map(([y,w,f,b])=>[[-w,y,f],[w,y,f],[w,y,b],[-w,y,b]]),0,i=>[1,.52,.64,.82][i])
 strip([[[ -12,45,61],[12,45,61],[12,45,57],[-12,45,57]],[[-8,65,51],[8,65,51],[8,65,47],[-8,65,47]]],3,()=>1)
}
