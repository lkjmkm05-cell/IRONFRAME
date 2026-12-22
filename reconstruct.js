import {restoreShins,toeRegion} from "./lower-plate.js"
import {traceTips,paleTips} from './crown-detail.js'
import {refineSeams,recoverBoot} from './seams.js'
import {surface} from './surface.js'
import {measureFrame} from './frame.js'
import {ownership} from './ownership.js'
import {profileCut,keepProfile,profileArm} from './profile-cut.js'
import {wrists,fins} from './photo-detail.js'
import {outline,isolate} from './contour.js'
import {panels} from './directions.js'
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const median=v=>v.sort((a,b)=>a-b)[v.length>>1]
const pair=new Set(['cap','upper','lower','fist','thigh','shin','foot'])
// Estimate the trunk axis from the lower body. Thin, detached weapons get no vote.
export function locate(p,index){
 const [left,top,width,h]=p.bounds,side=index===2||index===6
 if(h<60||width<12)throw Error('기체가 너무 작아. 단색 배경의 전신 사진을 골라 줘.')
 function runs(y){
  const row=[]
  for(let x=left;x<left+width;){
   if(!p.mask[y*p.w+x]){x++;continue}
   const a=x
   while(x<left+width&&p.mask[y*p.w+x])x++
   if(x-a>h*.026)row.push([a,x])
  }
  return row.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))
 }
 const centers=[]
 for(let y=top+Math.round(.54*h);y<top+.9*h;y++){
  const r=runs(y)
  if(!r.length)continue
  const [a,b]=r[0],second=r[1]
  if(!side&&second&&second[1]-second[0]>.52*(b-a)&&Math.abs(second[0]-a)<h*.32)
   centers.push((a+b+second[0]+second[1])/4)
  else centers.push((a+b)/2)
 }
 if(centers.length<.1*h)throw Error('다리 윤곽을 찾지 못했어. 발까지 보이는 사진을 골라 줘.')
 let x=median(centers)
 // Two separated shins give a better centre than a single broad boot.
 if(index===0||index===4){
  const mid=[]
  for(let j=Math.floor(top+h*.62);j<top+h*.91;j+=2){
   const [a,b]=runs(j).filter(([l,r])=>r-l>.06*h&&r-l<.245*h)
   if(!b)continue
   const distance=Math.abs(a[0]+a[1]-b[0]-b[1])/2
   if(distance>.11*h&&distance<.405*h)mid.push((a[0]+a[1]+b[0]+b[1])/4)
  }
  if(mid.length>h*.042&&Math.abs(median(mid)-x)>.044*h)x=median(mid)
 }
 if(index===0&&width/h<.63&&Math.abs(x-left-width/2)>width*.095)x=left+width/2
 const spans=[]
 for(let y=top+Math.round(h*.19);y<top+h*.37;y++){
  let l=x,r=x
  for(const [a,b] of runs(y)){
   if(a<x-.32*h||b>x+.32*h)continue
   l=Math.min(l,a);r=Math.max(r,b)
  }
  if(Math.min(x-l,r-x)>.05*h)spans.push(Math.min(x-l,r-x))
 }
 const reach=clamp((median(spans)||h*.22)-h*.035,h*.115,h*.22)
 // Look for the start of central armour beneath tall, off-axis fins.
 let crown=top
 for(let y=top;y<top+.36*h;y++){
  if(runs(y).some(([a,b])=>a<x+.025*h&&b>x-.025*h&&b-a>.047*h)){crown=y;break}
 }
 const floor=top+h,H=floor-crown
 // A symmetric pair of high, wide shoulder pods extends beyond the arm search.
 const wide=(index===0||index===4)&&width>H*.7&&crown-top>H*.095&&
  Math.abs(left+width/2-x)<H*.07
 if(wide)x=(left+width/2+x)*.5
 const neck=crown+(wide?.103:.128)*H
 // Locate waist and knee constrictions in the central column. Exclude
 // outer arm and scabbard runs before measuring the two legs.
 function narrow(lo,hi,ideal,limit){
  let best=Infinity,row=crown+ideal*H
  for(let y=Math.ceil(crown+lo*H);y<crown+hi*H;y+=2){
   let area=0
   for(let j=y-3;j<=y+3;j++)for(let i=Math.max(0,Math.floor(x-limit*H));i<Math.min(p.w,x+limit*H);i++)
    area+=p.mask[j*p.w+i]
   const score=area/7+Math.abs(y-crown-ideal*H)*.86
   if(area>H*.33&&score<best){row=y;best=score}
  }
  return row
 }
 const hip=side?crown+.43*H:narrow(.298,.393,.336,.108)+.053*H
 const knee=side?crown+.655*H:narrow(.51,.648,.572,.19)
 const m={x,neck,hip,knee,span:reach,floor,side,index}
 if(wide)m.wide=true
 if(index%2){
  // In a three-quarter view perspective lifts the far sole above the near one.
  m.soles=[-1,1].map(sign=>{
   for(let y=floor-1;y>floor-.205*H;y--){
    const run=runs(y).find(([l,r])=>sign*((l+r)/2-x)>.018*H&&Math.min(Math.abs(l-x),Math.abs(r-x))<.19*H&&r-l>.048*H)
    if(run)return y+1
   }
   return floor
  })
 }
 if(side)m.cut=profileCut(p,m)
 m.wrists=wrists(p,m)
 m.fins=wide?null:fins(p,m,crown)
 return m
}
export const proportions=measureFrame
// Partition the foreground into non-overlapping sockets. Never attach an
// outlying blade or a backpack fin to a nearby leg or head.
export function classify(m,x,y){
 const H=m.floor-m.neck,dir=m.index===6?-1:1
 const u=(x-m.x)/H,v=(y-m.neck)/(m.hip-m.neck),a=Math.abs(u)
 const rear=-dir*u
 if(m.soles){
  const d=m.index<4?1:-1
  if(v<0&&-d*u>.097&&!m.fins)return 'pack'
  if(v>=.85&&-d*u>.19+.11*Math.max(0,1.26-v)&&y<m.floor-.095*H)return 'blade'
  if(y>=m.knee){
   const sole=m.soles[+(x>=m.x)]
   if(y>=sole||a>.245)return null
   return y>=sole-Math.max(.092*H,(sole-m.knee)*.26)?'foot':'shin'
  }
 }
 if(m.cut&&keepProfile(m.cut,'cap',x,y))return 'cap'
 if(m.side&&rear>.108&&v<.55)return 'pack'
 if(m.side&&rear>.157&&v>=.55&&y<m.floor-.07*H)return 'blade'
 if(v<0&&m.fins){
  const f=m.fins[+(x>=m.x)]
  if(a>.058&&Math.abs(x-f.x-f.slope*(y-f.top))<f.w*.72)return 'pack'
 }
 if(v<0)return a<.101?'head':null
 if(y>=m.floor)return null
 if(m.side){
  if(a>.153)return null
  if(v<.23&&!m.cut)return 'cap'
  if(v<.23&&a>.071)return null
  if(v<.54)return 'upper'
  if(v<(m.wrists?.[0].v??.89))return 'lower'
  if(v<Math.max(1.1,(m.wrists?.[0].v??.89)+.24)){
   if(m.wrists&&Math.abs(x-m.wrists[0].x)>.061*H)return null
   return 'fist'
  }
 }else{
  const reach=m.span/H
  const wrist=m.wrists?.[+(x>=m.x)]
  if(a>reach+(v>.52&&v<1.46?.216:.131))return null
  if(a>reach*(v<.39?.65:.78)&&v<Math.max(1.23,(wrist?.v??.91)+.32)){
   if(v<.27)return 'cap'
   if(v<.52)return 'upper'
   const slope=wrist?.slope||0
   const offset=wrist?x-wrist.x:0
   if(wrist&&Math.abs(offset+slope*(y-m.neck-wrist.v*(m.hip-m.neck)))>H*.068)return null
   if(v<(wrist?.v??.91)+slope*offset/(m.hip-m.neck))return 'lower'
   return 'fist'
  }
  if(v<.51)return 'chest'
  if(v<.75)return 'core'
  if(v<1.06)return 'belt'
  if(a>reach+.028)return null
 }
 if(y<m.knee)return 'thigh'
 if(y>=m.floor-(m.floor-m.knee)*.27)return 'foot'
 return m.cut&&!keepProfile(m.cut,'shin',x,y)?null:'shin'
}
export function partition(p,m,refs){
 const {items,owner}=ownership(p,m,refs)
 const extras=new Map(items.map(({name,k},i)=>[name+':'+(k||0),i+1]))
 function register(name,k=0){
  const key=name+':'+k
  if(!extras.has(key))extras.set(key,items.push({name,k}))
  return extras.get(key)
 }
 const head=items.findIndex(a=>a.name==='head')+1
 for(let i=0;i<p.mask.length;i++){
  if(!p.mask[i])continue
  const x=i%p.w,y=i/p.w|0,coarse=classify(m,x,y)
  if(m.wide&&y<m.neck+.27*(m.hip-m.neck)){
   const u=Math.abs(x-m.x)/(m.floor-m.neck)
   if(u>(y<m.neck?.082:.096))owner[i]=register('cap',(x<m.x?1:-1)*(m.index===4?-1:1))
   else owner[i]=y<m.neck?head:register('chest')
   continue
  }
  if(m.side){
   if(m.trackArm&&coarse!=='cap'&&y<m.hip+.33*(m.hip-m.neck)){
    const part=profileArm(m,x,y)
    owner[i]=part?register(part):0
    continue
   }
   if(coarse!=='cap')owner[i]=coarse?register(coarse):0
   continue
  }
  const wing=coarse==='pack'&&(!owner[i]||m.fins||y<m.neck-.35*(m.hip-m.neck))
  if(wing||coarse==='blade'&&!owner[i])owner[i]=register(coarse)
  else if(y<m.neck-.55*(m.hip-m.neck)&&coarse==='head')owner[i]=head
  else if(y>=m.floor||m.soles&&y>=m.soles[+(x>=m.x)])owner[i]=0
 }
 const restored=restoreShins(p,m,items,owner)
 const moved=!m.side&&m.snap!==false?recoverBoot(p,m,items,owner)+refineSeams(p,m,items,owner):0
 const tips=traceTips(p,m,{items,owner})+paleTips(p,m,{items,owner})
 return {items,owner,moved:moved+restored,tips,restored}
}
export function extract(p,m,include,refs,grid=partition(p,m,refs),retry=true){
 const boxes=new Map(),H=m.floor-m.neck
 for(let i=0;i<p.mask.length;i++){
  const id=grid.owner[i]
  if(!id)continue
  const x=i%p.w,y=i/p.w|0,{name,k}=grid.items[id-1]
  const key=name+':'+k
  if(!boxes.has(key))boxes.set(key,{id,name,k,l:x,r:x,t:y,b:y,count:0})
  const box=boxes.get(key)
  box.l=Math.min(box.l,x);box.r=Math.max(box.r,x);box.t=Math.min(box.t,y);box.b=Math.max(box.b,y);box.count++
 }
 const list=[]
 for(const {id,name,k,l,t,r,b,count} of boxes.values()){
  if(include&&!include(name,k))continue
  const w=r-l+1,h=b-t+1
  if(count<.00064*H*H||w<4||h<4)continue
  if(name==='blade'&&(w<H*.15||h<H*.055))continue
  if(name==='pack'&&!m.fins&&(w<H*.085||h<H*.18))continue
  const scale=Math.min(1,180/Math.max(w,h)),W=Math.round(w*scale),B=Math.round(h*scale)
  const data=new Uint8ClampedArray(W*B*4),bits=new Uint8Array(W*B)
  for(let i=0;i<bits.length;i++){
   const x=l+Math.floor(i%W*w/W),y=t+Math.floor((i/W|0)*h/B),j=y*p.w+x
   if(grid.owner[j]!==id)continue
   bits[i]=1;data.set(p.raw.data.subarray(j*4,j*4+4),i*4)
  }
  // Straighten a diagonal scabbard along its long axis before mounting.
  if(name==='blade'){
   const src=bits.slice(),rgb=data.slice()
   bits.fill(0)
   for(let row=0;row<B;row++){
    const line=src.subarray(row*W,(row+1)*W),tip=m.index<4?line.indexOf(1):line.lastIndexOf(1)
    if(tip<0)continue
    for(let u=0;u<W;u++){
     const col=tip+(m.index<4?1:-1)*(u-Math.floor(W*.28))
     if(col<0||col>=W||!line[col]||Math.abs(col-tip)>W*.26)continue
     const i=row*W+u,j=row*W+col
     bits[i]=1;data.set(rgb.subarray(j*4,j*4+4),i*4)
    }
   }
  }
  const mask=isolate(bits,W,B,false,true),shape=outline(mask,W,B)
  if(!shape)continue
  const flip=!m.index&&k===1
  shape.panels=panels(mask,{data,width:W,height:B},shape,flip,outline)
  surface(mask,{data,width:W},shape,flip,m.index%2?72:180,
   name==='blade'?null:{data:p.raw.data,width:p.w,mask:grid.owner,id,x:l,y:t,sx:w/W,sy:h/B})
  if(flip)shape.paths=shape.paths.map(loop=>loop.map(([x,y])=>[1000-x,y]))
  const area=mask.reduce((sum,v)=>sum+v,0)
  const [, ,bw,bh]=shape.box
  if(m.wide&&name==="cap")shape.pod=[bw/scale/H,bh/scale/H]
  const fill=area/(bw*bh)
  const measure={width:bw/scale/H,height:bh/scale/H,fill,cx:l+(shape.box[0]+bw/2)*w/W,cy:t+(shape.box[1]+bh/2)*h/B}
  if(retry&&name==="foot"&&(fill<.30||bw/bh>=4)){
   const region=toeRegion(p,m,grid,id)
   const boot=region&&extract(p,m,(n,s)=>n===name&&s===k,refs,region,false)[0]
   if(boot&&boot.measure.fill>.3&&boot.measure.width<4*boot.measure.height){list.push(boot);continue}
  }
  if(name==='pack'&&!m.index&&m.fins){
   shape.wings=true
   shape.mount=[(measure.cx-m.x)/H,(m.neck-measure.cy)/H,measure.width,measure.height]
  }
  list.push({name,k,shape,measure})
 }
 return list
}

export function reflect(shape){
 const flip=part=>({...part,paths:part.paths.map(path=>path.map(([x,y])=>[1000-x,y]))})
 return {...flip(shape),...(shape.skin?{skin:{...shape.skin,flip:!shape.skin.flip}}:{}),panels:shape.panels.map(flip)}
}
