import {sweptHead} from './swept-head.js'
import {wideSections,atSection} from './articulation.js'
import {outline} from './contour.js'
import {surface} from './surface.js'
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export const styles={head:'장두형',chest:'소형 흉갑',cap:'대형 곡면형',upper:'원통형',lower:'나팔형',belt:'스커트형',shin:'나팔형',foot:'뾰족형',pack:'꼬리형',thigh:'곡면형',core:'원통형',fist:'곡면형'}
export const curved=opt=>opt?.form==='curved'||(!opt?.form&&opt?.shape?.curved)
// Top is an orthographic measurement, never a ninth yaw angle.
export function overhead(p){
 const [x,y,w,h]=p.bounds
 if(w<12||h<8)throw Error('기체 전체가 보이는 윗면 사진이 필요해.')
 function band(a,b){
  const depths=[],centers=[]
  for(let i=Math.floor(w*a);i<w*b;i++){
   let lo=h,hi=-1
   for(let j=0;j<h;j++)if(p.mask[(j+y)*p.w+x+i]){lo=Math.min(lo,j);hi=j}
   if(hi>lo){depths.push((hi-lo+1)/w);centers.push((hi+lo)*.5/w)}
  }
  const median=v=>v.sort((a,b)=>a-b)[v.length>>1]
  return [median(depths),median(centers)]
 }
 const [body,mid]=band(.42,.58),result={body:clamp((body||.34)/.34,.82,1.23)}
 if(!body)throw Error('중앙에 몸통이 보이도록 다시 찍어 줘.')
 for(const k of [1,-1]){
  const [width,center]=k===1?band(.09,.31):band(.69,.91)
  // Estimate shoulder span from the inner change in cross-section.
  let inner=.17
  for(let i=12;i<42;i+=2){
   const u=k===1?i/100:1-i/100
   const [local]=band(u-.01,u+.01)
   if(!local||local>1.7*(width||.13)){inner=i/100;break}
   inner=(i+2)/100
  }
  result[k]={span:clamp(inner/.40,.9,1.08),depth:clamp((width||.13)/.13,.62,1.6),sweep:clamp((center-mid||0)*900,-135,135)}
 }
 return result
}
export function isWide(p){
 const [x,y,w,h]=p.bounds
 if(w<1.12*h)return false
 let high=0,low=0
 for(let j=0;j<h;j+=3)for(let i=0;i<w;i+=3){
  if(Math.abs(i/w-.5)<.31||!p.mask[(j+y)*p.w+x+i])continue
  if(j<h*.34)high++
  if(j>h*.5)low++
 }
 return high>20&&high>low*2
}
// Coordinates relative to the fitted silhouette. Left and right sample their
// own painted surfaces. Rear samples cross the centreline exactly once.
const regions={
 head:[-.034,.135,.034,.324],chest:[-.081,.218,.081,.422],core:[-.058,.40,.058,.49],
 belt:[-.132,.455,.132,.61],cap:[.084,0,.5,.38],upper:[.089,.266,.17,.419],
 lower:[.122,.375,.213,.555],fist:[.153,.54,.214,.615],thigh:[.036,.53,.115,.695],
 shin:[.045,.65,.206,.93],foot:[.108,.89,.19,1],pack:[-.088,.305,.088,.59]}
function cut(p,name,k,rear){
 const [x,y,w,h]=p.bounds
 let [a,b,c,d]=regions[name]
 if(rear&&name==='head'){a=-.031;c=.031;b=.155;d=.273}
 if(rear&&name==='chest'){a=-.075;c=.075;b=.224;d=.317}
 if(rear&&name==='cap'){a=.08;d=.34}
 const side=(rear?1:-1)*k
 if(side<0)[a,c]=[-c,-a]
 const left=x+Math.floor((.5+a)*w),top=y+Math.floor(b*h),W=Math.ceil((.5+c)*w)-Math.floor((.5+a)*w),H=Math.ceil(d*h)-Math.floor(b*h)
 const mask=new Uint8Array(W*H),data=new Uint8Array(W*H*4)
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const u=(top+j)*p.w+left+i,t=j*W+i
  if(!p.mask[u])continue
  const radius=Math.abs((left+i-x)/w-.5),v=(top+j-y)/h
  if(name==='cap'&&radius<.09+.09*Math.max(0,v-.17))continue
  if(name==='upper'&&radius>.114+.32*(v-.26))continue
  if(name==='lower'&&radius<.128+.1*(v-.375))continue
  if(name==='belt'&&radius>.063&&v<.485)continue
  mask[t]=1;data.set(p.raw.data.subarray(4*u,4*u+4),4*t)
 }
 const shape=outline(mask,W,H)
 if(!shape)return
 surface(mask,{data,width:W},shape,false,224)
 if(!shape.skin)return
 shape.curved=true;shape.panels=[]
 const {rgba,W:sw,H:sh}=shape.skin
 const offset=4*(Math.floor(sh/2)*sw+Math.floor(sw/2))
 shape.color='#'+Array.from(rgba.slice(offset,offset+3),v=>v.toString(16).padStart(2,'0')).join('')

 return shape
}
export function fitWide(sources,include=()=>true){
 const views={0:[]},issues=[],front=sources[0].p
 for(const name of Object.keys(regions)){
  const rear=name==='pack'
  if(rear&&!sources[4])continue
  for(const k of ['head','chest','core','belt','pack'].includes(name)?[0]:[1,-1]){
   if(!include(name,k))continue
   const shape=cut(rear?sources[4].p:front,name,k,rear)
   if(!shape){issues.push({name,k,i:0});continue}
   if(name==='cap')shape.span=clamp(front.bounds[2]/front.bounds[3]*.416*1020,408,695)
   views[0].push({name,k,shape})
   if(sources[4]&&['head','chest','cap','shin','lower','thigh'].includes(name)){
    const back=cut(sources[4].p,name,k,true)
    if(back)(views[4]??=[]).push({name,k,shape:back})
   }
  }
 }
 // The outside boot is the lower of the two feet in a profile.
 for(const i of [2,6]){
  const p=sources[i]?.p
  if(!p)continue
  const [x,y,w,h]=p.bounds,box=[x,y+Math.floor(h*.919),w,Math.ceil(h*.081)]
  const shape={box,paths:[[[0,0],[1000,0],[1000,1000],[0,1000]]],panels:[]}
  surface(p.mask,{width:p.w,data:p.raw.data},shape)
  if(shape.skin)for(const k of [-1,1])if(include('foot',k))(views[i]??=[]).push({name:'foot',k,shape})
 }
 const side=sources[2]?.p||sources[6]?.p
 const ratios=[1,3,5,7].map(i=>sources[i]?.p.bounds).filter(Boolean).map(b=>b[2]/b[3])
 const turn=ratios.length?clamp(ratios.reduce((a,b)=>a+b)/ratios.length,.64,1.12):.85
 const fit={turn,sections:wideSections(sources),leg:478,torso:412,arm:143,elbow:.45,knee:.4,pelvis:87,span:168,shoulder:42,stance:.71,
  crest:side?clamp(side.bounds[2]/side.bounds[3]*665,235,452):345}
 return {views,issues,fit}
}
// Cross sections share the joint coordinate system. Sweep the shoulder
// shell along its span, using the photographed outline for both boundaries.
export function curvedMesh(name,k,opt,w,h,d,skins,{point,quad,tri}){
 const s=skins[0],sign=-k,plan=opt.plan?.[k],rear=skins[4]?4:0
 if(name==='cap'){
  const length=(opt.shape.span||480)*(plan?.span||1),depth=plan?.depth||1
  const strips=[]
  for(let i=0;i<=36;i++){
   const u=i/36,x=k===1?1-u:u
   let a=1,b=0
   for(let j=0;j<s.H;j++){
    const r=s.rows[j]
    if(r&&x>=r[0]-.008&&x<=r[1]+.008){a=Math.min(a,j/s.H);b=Math.max(b,(j+1)/s.H)}
   }
   if(a>b){a=.46*(1-u);b=a+.08}
   const row=[]
   for(let f=0;f<16;f++){
    const theta=f*Math.PI/8,v=.5-.5*Math.cos(theta),t=a+(b-a)*v
    const taper=1+.58*(atSection(opt.plan?.sections?.[k],u)-1)+.22*(atSection(opt.section,t)-1)
    const z=(1-u)*36+u*(plan?.sweep??-45)+(plan?.bow||0)*Math.sin(Math.PI*u)+depth*taper*((1-v)*35+Math.sin(theta)*(opt.turn||.85)*77*(1-.9*u))
    row.push([[(length*u-42)*sign,260-t*393,z],x,t])
   }
   strips.push(row)
  }
  for(let i=0;i<36;i++)for(let j=0;j<16;j++){
   const view=j<8?0:rear
   function p(a,b){const [pos,x,y]=strips[a][b%16];return point(pos,view,view?1-x:x,y)}
   quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),.82+.17*Math.cos(j*Math.PI/8))
  }
  for(const i of [0,36])for(let j=1;j<15;j++)tri(...[0,j,j+1].map(n=>{const [p,x,y]=strips[i][n];return point(p,0,x,y)}),.6)
  return
 }
 // y, lateral radius, depth radius, longitudinal offset
 function loft(rows,fixed){
  const n=16
  function v(i,j,back){
   const [y,r,t,z=0]=rows[i],a=j*2*Math.PI/n,x=Math.sin(a),f=Math.cos(a)
   const view=back?rear:0,skin=skins[view]
   const u=(rows[0][0]-y)/(rows[0][0]-rows.at(-1)[0]),bounds=skin.rows[Math.round(u*(skin.H-1))]||[0,1]
   const uv=bounds[0]+(.5+(view?-.49:.49)*x)*(bounds[1]-bounds[0])
   if(name==='foot'&&(skins[2]||skins[6])){
    const idx=skins[2]?2:6,coord=(z+f*t+112)/336
    const scale=1+.39*(atSection(opt.section,u)-1)
   return point([x*r,y,z+f*t*scale],idx,idx===2?coord:1-coord,u)
   }
   if(back&&!rear&&['head','chest'].includes(name))return point([x*r,y,z+f*t],0,.5,.1)
   const scale=1+.39*(atSection(opt.section,u)-1)
   return point([x*r,y,z+f*t*scale],view,...(fixed||[uv,u]))
  }
  for(let j=0;j<n;j++){
   const back=j>=4&&j<12,p=(i,l)=>v(i,l,back)
   for(let i=0;i<rows.length-1;i++)quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),.68+.31*Math.abs(Math.cos((j+.5)*2*Math.PI/n)))
   for(const i of [0,rows.length-1])if(j>0&&j<n-1)tri(p(i,0),p(i,j),p(i,j+1),.7)
  }
 }
 if(name==='head')return sweptHead(opt,{point,quad,tri})
 if(name==='chest')loft([[9,109,74],[-27,138,98],[-102,142,114,9],[-158,116,96,24],[-185,77,76,12]])
 if(name==='core')loft([[57,82,73],[-45,81,74],[-115,103,83]])
 if(name==='belt')loft([[50,100,85],[10,121,106],[-56,109,124],[-109,54,91]])
 if(name==='upper')loft([[27,39,50],[-12,61,63],[-h*.78,40,41],[-h-14,42,40]])
 if(name==='lower')loft([[25,84,74],[7,89,76],[-42,59,54],[-h*.79,47,53],[-h-9,62,51]])
 if(name==='skirt'){
  const offset=k===1?0:.63
  for(let i=0;i<10;i++){
   const v=(j,t)=>point([sign*(79+j*11+33*t),21-t*(96+13*Math.sin(j*1.1)),(5-j)*(14+10*t)],0,offset+(k===1?10-j:j)*.037,.25+.75*t)
   quad(v(i,0),v(i+1,0),v(i+1,1),v(i,1),.94-i*.045)
  }
 }
 if(name==='fist')loft([[12,39,42],[-44,35,39],[-62,27,33]])
 if(name==='thigh')loft([[21,65,70],[-h*.46,77,78],[-h+10,53,58],[-h-23,38,35]])
 if(name==='shin')loft([[27,40,55],[-7,57,66],[-h*.25,62,69],[-h*.68,101,99],[-h*.84,131,118],[-h+5,91,101]])
 if(name==='foot')loft([[23,42,53],[-23,66,86,16],[-58,63,149,46],[-74,49,164,60],[-84,36,123,48]])
 if(name==='pack')loft([[-57,50,19,-81],[-100,99,41,-125],[-148,134,43,-185],[-234,88,32,-288],[-303,6,5,-361]])
}
