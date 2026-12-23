// Horizontal armour contours in model coordinates. Each face shares its rim
// with the next panel; only the UV seam changes at the temples and shoulders.
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
function shell(rows,paint,{quad,tri}){
 const n=rows[0].length
 for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){
  const next=(i+1)%n
  const vertex=(r,k)=>paint(rows[r][k],r,k,j,i)
  quad(vertex(j,i),vertex(j+1,i),vertex(j+1,next),vertex(j,next),paint.light(j,i))
 }
 for(const r of [0,rows.length-1]){
  const v=k=>paint(rows[r][k],r,k,r,0)
  for(let k=1;k<n-1;k++)tri(v(0),v(k),v(k+1),r?.45:.95)
 }
}
function bilateral(half){
 return [...half,...half.slice(1,-1).reverse().map(([x,y,z])=>[-x,y,z])]
}
function swatch(s,u0,v0,u1,v1,score){
 let best=-Infinity,uv=[.5,.5]
 for(let y=Math.floor(v0*s.H);y<v1*s.H;y++)for(let x=Math.floor(u0*s.W);x<u1*s.W;x++){
  const j=4*(y*s.W+x),c=s.rgba
  const value=score(c[j],c[j+1],c[j+2])
  if(value>best){best=value;uv=[x/(s.W-1||1),y/(s.H-1||1)]}
 }
 return uv
}
// A closed, tapered mechanical rib, also used for crest blades.
function rib(start,end,width,depth,tip,uv,{quad,tri,point}){
 const [x,y,z]=start,[a,b,c]=end
 const len=Math.hypot(b-y,a-x)||1,dx=(b-y)/len,dy=(x-a)/len
 const rows=[0,.26,1].map((t,i)=>{
  const w=[width,width*.87,tip][i],d=i===2?depth*.36:depth
  return [[-w,0],[-w*.6,d],[w*.6,d],[w,0],[w*.65,-d],[-w*.65,-d]].map(([p,q])=>[x+t*(a-x)+p*dx,y+t*(b-y)+p*dy,z+t*(c-z)+q])
 })
 const paint=p=>point(p,0,...uv)
 paint.light=(_,i)=>[.77,1,.62,.36,.52,.74][i]
 shell(rows,paint,{quad,tri})
}
export function crown(shape){
 // The first central run is the dome. Detached runs above it are antennae.
 const path=shape.paths[0],tips=[null,null]
 let top=.015,mid=.5
 for(let j=1;j<55;j++){
  const hits=[],v=j*10
  for(let i=0;i<path.length;i++){
   const [x,y]=path[i],[a,b]=path[(i+1)%path.length]
   if((y>v)!==(b>v))hits.push((x+(a-x)*(v-y)/(b-y))/1000)
  }
  hits.sort((a,b)=>a-b)
  let found=false
  for(let i=1;i<hits.length;i+=2){
   const u=(hits[i]+hits[i-1])/2,w=hits[i]-hits[i-1]
   if(Math.abs(u-.5)<.14&&w>.105){top=j/100;mid=clamp(u,.43,.57);found=true;break}
   if(w<.17&&Math.abs(u-.5)>.115)tips[+(u>.5)]??=[u,j/100]
  }
  if(found)break
 }
 if(top<.08)tips.fill(null)
 return {top,mid,tips}
}
export function helmet(shape,skins,covered,api){
 const {point,quad,tri}=api,s=skins[0],{top,mid,tips}=crown(shape)
 const t=s.template
 if(t)facePlates(t,api)
 const white=t?ink(0):swatch(s,.24,top,.75,top+.24,(r,g,b)=>Math.min(r,g,b))
 const dark=t?ink(1):swatch(s,.33,.56,.67,.94,(r,g,b)=>-r-g-b)
 const base=covered?.911:.952,sideWidth=tips.some(Boolean)?.317:.475
 // Height, temple half-width, brow/nose projection, cheek, temple and nape.
 const sections=[
  [122,19,17,12,1,-28],[114,34,33,27,7,-46],
  [96,48,47,36,12,-56],[78,52,59,44,14,-61],
  [66,53,62,42,11,-61],[57,52,49,33,8,-60],
  [43,51,53,40,9,-58],[27,48,57,39,6,-51],
  [13,39,60,32,-1,-39],[6,24,47,27,0,-26]]
 const rows=sections.map(([y,width,f,c,temple,b],j)=>{const w=width*(t?.slim&&j>5?1-(j-5)*.048:1);return bilateral([
  [0,y,f],[w*.34,y,f-(j>=5?9:3)],[w*.73,y,c],[w,y,temple],
  [w*.94,y,b*.56],[w*.56,y,b*.91],[0,y,b]
 ])})
 const paint=(p,r,k,j,i)=>{
  if(t)return point(p,0,...ink(j===4&&(i<2||i>=10)||j===8?1:0))
  const [x,y,z]=p,v=top+(base-top)*(122-y)/116
  // Keep shoulder and collar pixels off the jaw; taper the sample
  // towards the chin without flattening the side geometry.
  if(i<=2||i>=9){
   if((i===2||i===9)&&j>=6)return point(p,0,...white)
   const extent=covered&&r>5?1-(r-5)*.092:1
   return point(p,0,mid+x*sideWidth*extent/53,v)
  }
  const view=i<5?6:i>6?2:4
  if(!covered&&skins[view]&&view!==4){
   return point(p,view,.5+(view===2?1:-1)*z/142,.31+.61*(122-y)/116)
  }
  return point(p,0,...(j>=7?dark:white))
 }
 paint.light=(j,i)=>[1,.97,.79,.7,.64,.76,.82,.68,.75,.86,.98,1][i]*(j===5?.79:1)
 shell(rows,paint,api)
 // A rear spine bridges the nape panels. Never map the backpack over the skull.
 // Follow the actual nape instead of burying a straight fin in the shell.
 const spine=[[119,-19,8],[109,-39,12],[94,-55,14],[77,-61,15],[49,-60,14],[28,-52,11],[17,-43,8]]
 const rail=spine.map(([y,z,w])=>[[-w,y,z+7],[-w,y,z-3],[-w*.74,y,z-6],[w*.74,y,z-6],[w,y,z-3],[w,y,z+7]])
 const rearPaint=(p,r,k,j,i)=>point(p,0,...(j===2&&i===2?dark:white))
 rearPaint.light=(j,i)=>[.55,.79,1,.8,.58,.55][i]
 shell(rail,rearPaint,api)
 for(const k of [-1,1]){
  rib([k*28,61,-52],[k*25,32,-47],7,5,6,white,api)
  rib([k*25,39,-52],[k*25,35,-52],4,1,4,dark,api)
 }
 // Cheek rails and ear covers overlap the same helmet cross sections.
 for(const k of [-1,1]){
  const ear=[[82,42,12],[72,55,24],[47,56,24],[33,47,16]].map(([y,x,r])=>
   [[-13,1],[0,1],[4,.7],[4,-.7],[0,-1],[-13,-1]].map(([dx,t])=>[k*(x+dx),y,-13+r*t]))
  const coat=p=>point(p,0,...white)
  coat.light=(j,i)=>[.52,.8,j===1?.68:.5,.48,.34,.45][i]
  shell(ear,coat,api)
  // Recessed ear slot and brow seam, aligned with the temple facets.
  rib([k*60,69,-20],[k*60,48,-20],7,3,6,dark,api)
  for(const y of [52,58,64])rib([k*61,y,-27],[k*61,y+1,-13],1.4,1.4,1,white,api)
  rib([k*42,43,-40],[k*34,19,-28],5,5,3,white,api)
  rib([k*48,78,-6],[k*40,87,-29],5,5,3,white,api)
  rib([k*44,60,26],[k*32,15,33],7,6,5,white,api)
  const tip=tips[+(k>0)]
  if(t||!tip)continue
  const [u,v]=tip
  const ink=swatch(s,clamp(u-.025,0,.94),v,clamp(u+.025,.055,1),v+.06,(r,g,b)=>r+g+b)
  rib([k*4,60,59],[k*clamp(Math.abs(u-mid)*192,53,110),118+Math.min(55,top*169)-v*106,43],8,5,2.6,ink,api)
  const lateral=shape.paths[0].some(([x,y])=>k*(x/1000-mid)>.39&&y>350&&y<540)
  if(lateral&&Math.abs(u-mid)<.44)rib([k*12,64,53],[k*86,104,21],5,4,1.8,white,api)
 }
}
export function breastplate(w,h,d,skins,api){
 const {point}=api
 const s=skins[0],t=s.template,metal=t?ink(1):swatch(s,.1,.33,.9,.9,(r,g,b)=>-Math.abs(42-(r+g+b)/3)-Math.max(r,g,b)+Math.min(r,g,b))
 if(t)chestPlates(t,w,h,d,api)
 const collar=t?ink(2):swatch(s,.12,0,.88,.22,(r,g,b)=>Math.max(r,g,b)-Math.min(r,g,b)+.3*(r+g+b))
 // Height fraction, half breadth, keel depth, shoulder depth, texture row.
 // Keep a shared rim across all panels, with a sharp break below the cockpit.
 const profile=[
  [0,.84,.49,.385,0],[.075,.96,.63,.49,.04],
  [.30,1,.96,.606,.165],[.335,1,1,.61,.194],
  [.38,.99,.985,.59,.255],[.70,.89,.795,.48,.65],
  [.9,.77,.554,.39,.90],[1,.70,.44,.32,1]]
 const rows=profile.map(([v,width,keel,shoulder])=>{
  const bounds=s.rows[Math.round(v*(s.H-1))]
  if(bounds&&v>.1)width=.72*width+.28*clamp(bounds[1]-bounds[0],.77,1)
  const x=w*.54*width,y=14-(h+24)*v
  const z=d*(keel+(t?(t.depth-1)*.45*Math.sin(Math.PI*v):0))
  return bilateral([[0,y,z],[x*.254,y,z-d*.013],[x*.355,y,d*shoulder],
   [x*.81,y,d*(shoulder-.078)],[x,y,d*.17],[x*.94,y,-d*.27],[x*.67,y,-d*.47],[0,y,-d*.5]])
 })
 const paint=(p,r,k,j,i)=>{
  if(t){
   const center=i===0||i===13,edge=i===1||i===12
   const cap=t.window?7:2
   if(center||edge){
    const color=j<2?(center?cap:2):j===2||j===3?0:t.stripe&&j===4?6:t.split&&j===4?0:3
    return point(p,0,...ink(color))
   }
   return point(p,0,...ink(j>=(t.window?4:5)?5:0))
  }
  const [x,y,z]=p,v=profile[r][4]
  // The deep side return belongs to the centre armour. Stretching a narrow
  // stripe from the front across that wall creates a false gold side panel.
  if((i===1||i===12)&&j>=2){
   const rim=k===1||k===13
   return point(p,0,.5+Math.sign(x)*(rim?.109:.06),v)
  }
  if(i<3||i>=11)return point(p,0,.5+x/(w*.91),v)
  if(i>=5&&i<9&&skins[4])return point(p,4,.5-x/w,v)
  const side=i<7?6:2
  if(skins[side])return point(p,side,.5+(side===2?1:-1)*z/(1.15*d),v)
  if(i===3||i===10){
   const diag=i===3?7:1
   if(skins[diag])return point(p,diag,.5+Math.sign(x)*(.28-.43*z/d),v)
  }
  return point(p,0,...(j<3?collar:metal))
 }
 paint.light=(j,i)=>[1,.63,.99,.73,.54,.73,.82,.82,.74,.58,.77,1,.68,1][i]*
  ((i<3||i>=11)?[1,.96,1,.85,.81,.7,.58][j]:1)
 shell(rows,paint,api)
 // A low collar closes the neck socket while leaving room for head tilt.
 const neck=[[21,51,44],[16,64,50],[5,67,51]].map(([y,x,z])=>
  bilateral([[0,y,z+7],[x*.74,y,z],[x,y,0],[x*.79,y,-z],[0,y,-z]]))
 const trim=p=>point(p,0,...metal)
 trim.light=j=>j===0?1:.65
 shell(neck,trim,api)
 for(const sign of [-1,1]){
  rib([sign*62,9,-6],[sign*72,24,38],9,10,8,collar,api)
  rib([sign*w*.53,-h*.33,-22],[sign*w*.51,-h*.6,-30],8,6,7,metal,api)
 }
}

// Bevelled polygon with a solid return into the parent shell.
const ink=n=>[n/7,.5]
function panel(poly,z,depth,color,api,shade=1){
 const cx=poly.reduce((a,p)=>a+p[0],0)/poly.length,cy=poly.reduce((a,p)=>a+p[1],0)/poly.length
 const rings=[[1,-depth],[1,-2],[.88,0]].map(([scale,d])=>poly.map(([x,y])=>
  api.point([cx+(x-cx)*scale,cy+(y-cy)*scale,(typeof z==='function'?z(x,y):z)+d],0,...ink(color))))
 for(let i=0;i<poly.length;i++){
  const k=(i+1)%poly.length
  for(let r=0;r<2;r++)api.quad(rings[r][i],rings[r][k],rings[r+1][k],rings[r+1][i],shade*(r?(poly[i][1]>=cy?1:.59):.46))
  if(i>0&&k)api.tri(rings[2][0],rings[2][i],rings[2][k],shade*.94)
 }
}
function facePlates(t,api){
 const plate=(poly,z,d,c)=>panel(poly,z,d,c,api)
 const jaw=t.slim?14:20
 for(const k of [-1,1]){
  const side=(poly,z,d,c)=>plate(poly.map(([x,y])=>[k*x,y]),z,d,c)
  const slope=x=>66-Math.abs(x)*.43
  side([[0,67],[37,74],[34,52],[15,43],[0,49]],slope,14,1)
  side([[4,59],[31,66],[27,55],[10,51]],x=>slope(x)+3,5,4)
  side([[0,49],[jaw,45],[jaw-4,21],[0,12]],x=>68-Math.abs(x)*.65,17,0)
  side([[29,48],[47,60],[46,22],[jaw+4,10]],x=>68-Math.abs(x)*.72,20,0)
  for(let j=0;j<3;j++)rib([k*39,45-7*j,42],[k*46,49-7*j,35],1.6,2,1,ink(1),api)
  rib([k*3,66,67],[k*t.reach,t.angle,57],9,5,2,ink(2),api)
  if(t.prongs===4)rib([k*12,75,53],[k*31,161,29],6,4,2.5,ink(6),api)
  if(!t.slim)for(let y of [34,40])rib([0,y,69],[k*10,y-4,62],1.25,1,1,ink(1),api)
 }
 rib([0,87,43],[0,125,8],12,8,9,ink(0),api)
 plate([[-7,109],[7,109],[6,92],[-6,92]],49,22,7)
 plate([[-13,89],[13,89],[10,70],[0,57],[-10,70]],74,30,3)
 plate([[-8,28],[8,28],[6,10],[0,t.slim?2:6],[-6,10]],71,19,5)
}
function chestPlates(t,w,h,d,api){
 const plate=(poly,z,c,depth=31)=>panel(poly.map(([x,y])=>[x*w/245,14-y*(h+24)/210]),typeof z==='number'?z*d/175:z,depth,c,api)
 for(const k of [-1,1]){
  const wing=(poly,z,c)=>plate(poly.map(([x,y])=>[x*k,y]),x=>d/175*(z-.21*Math.abs(x)*245/w),c)
  if(!t.window)wing([[40,18],[106,11],[123,58],[109,132],[39,143]],112,0)
  if(t.window){
   wing([[38,57],[111,43],[103,70],[40,89]],120,4)
   wing([[39,84],[104,67],[95,133],[39,145]],109,5)
  }else{
   const top=t.frame?44:t.split?103:83,bottom=t.frame?115:t.split?139:132
   wing([[38,top],[111,top-10],[105,bottom-7],[41,bottom]],118,4)
   wing([[43,top+6],[105,top-4],[100,bottom-13],[46,bottom-6]],121,1)
   for(let i=0;i<t.slats;i++){
    const y=top+5+(bottom-top-10)*(i+.5)/t.slats
    wing([[45,y-4],[103,y-13],[101,y-6],[45,y+3]],124,4)
   }
  }
  rib([k*55,28,-29],[k*47,22,64],8,7,7,ink(2),api)
  const ridge=[k*w*.142,14-(h+24)*.30,d*(.96+(t.depth-1)*.36)]
  rib([k*47,22,64],ridge,7,6,5,ink(2),api)
  if(!t.frame)wing([[54,22],[101,17],[106,26],[53,33]],115,0)
 }
 if(t.frame)for(const k of [-1,1])plate([[k*36,42],[k*109,16],[k*112,49],[k*42,75]],x=>130-Math.abs(x)*.2,4)

}
