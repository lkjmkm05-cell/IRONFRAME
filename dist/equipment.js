import {wings} from './span.js'
import {gearMap} from './gear-map.js'
import {mounts} from './region.js'
import {regionBounds} from './region.js'
import {photo} from './scan.js'
import {singlePart} from './parts.js'
export function equipment(read,save,notify){
 const $=id=>document.getElementById(id),mount=$('gearMount'),input=$('gearFile')
 const pivot=value=>{
  const id=mount.value,item=read().gear?.[id]
  if(item)save(id,{...item,pivot:value})
 }
 const paint=gearMap($('gearMap'),pivot)
 $('gearReset').onclick=()=>pivot(null)
 const keys=['size','angle','lift','shift','depth','deploy']
 function show(){
  const cfg=read(),gear=cfg.gear?.[mount.value]
  $('gearBay').hidden=!cfg.fit
  $('gearTune').hidden=!gear
  $('gearCount').textContent=Object.keys(cfg.gear||{}).length+' / '+Object.keys(mounts).length
  $('wingTune').hidden=!mount.value.startsWith('wing')
  if($('gearBay').open)paint(mount.value,gear,cfg.fit)
  const anchor=$('gearAnchor')
  anchor.hidden=!mount.value.startsWith('cap')
  anchor.value=gear?.anchor||'auto'
  if(anchor.options?.[0])anchor.options[0].textContent=gear?.inset?'자동 · 등':'자동 · 어깨'
  if(gear)for(const key of keys){
   $(key+'Gear').value=gear[key]??(key==='deploy'?12:0)
   $(key+'Gear').nextElementSibling.textContent=gear[key]??(key==='deploy'?12:0)
  }
 }
 $('gearBay').ontoggle=show
 mount.onchange=show
 $('gearAnchor').onchange=e=>save(mount.value,{...read().gear[mount.value],anchor:e.target.value})
 for(const key of keys)$(key+'Gear').oninput=e=>{
  const id=mount.value
  save(id,{...read().gear[id],[key]:+e.target.value},id+key)
 }
 $('gearRemove').onclick=()=>save(mount.value,null)
 $('gearLoad').onclick=()=>input.click()
 input.onchange=async()=>{
  const file=input.files[0],cfg=read(),id=mount.value
  if(!file)return
  const url=URL.createObjectURL(file)
  try{
   const im=new Image();im.src=url;await im.decode()
   if(cfg!==read()||id!==mount.value)return notify('장착 위치가 바뀌었어. 다시 선택해 줘.')
   const shape=singlePart(photo(im,'scan'),'pack',0,0)[0]?.shape
   if(!shape?.skin)throw Error()
   const size=/^(wing|fist)/.test(id)?Math.max(65,Math.round(430*Math.min(1,shape.box[3]/shape.box[2]))):330
   save(id,{shape,size,angle:0,lift:0})
   notify('장비를 장착했어. 크기와 각도를 맞춘 후 동작을 확인해 줘.')
  }catch{notify('장비만 보이도록 찍은 사진이나 투명 PNG를 골라 줘.')}
  finally{URL.revokeObjectURL(url);input.value=''}
 }
 return show
}

// Search outside the shoulder joints, independently on each side. Only
// accept tall continuous plates. Never mirror a shield to the opposite arm.
export function proposals(p,m,type){
 const pair=wings(p,m)
 if(pair)return pair
 const gear={}
 // Look for long uninterrupted outboard rails, even on unclassified builds.
 if(m.detail&&type!=='long'){
  const [l,t,W,H]=p.bounds
  for(const k of [1,-1]){
   const cols=[]
   for(let x=l;x<l+W;x++){
    if(k*(m.x-x)<.18*H)continue
    let y=t
    while(y<t+.15*H&&!p.mask[y*p.w+x])y++
    if(!p.mask[y*p.w+x])continue
    let end=y
    while(end<t+.87*H&&p.mask[end*p.w+x])end++
    if(end-y>.49*H)cols.push({x,y,end})
   }
   if(cols.length<H*.018)continue
   const mid=cols[Math.floor(cols.length/2)].x
   const a=Math.max(l,Math.round(mid-.06*H)),b=Math.min(l+W,Math.round(mid+.06*H))
   const y=Math.min(...cols.map(o=>o.y)),end=Math.max(...cols.map(o=>o.end))
   gear['cap'+k]=[a,y,b-a,end-y]
  }
  return gear
 }
 if(type!=='long'&&type!=='orb')return gear
 const [x,y,w,h]=p.bounds,H=m.floor-m.neck
 // Start at the two high fins. Close-set backpack fins end where
 // the silhouette merges into the shoulders. Outer pods extend past the arm.
 if(type==='long'){
  const y0=y+Math.floor(h*.087),runs=[]
  for(let i=x;i<x+w;i++)if(p.mask[y0*p.w+i]){
   if(!runs.length||runs.at(-1)[1]+5<i)runs.push([i,i])
   else runs.at(-1)[1]=i
  }
  const peaks=runs.filter(([l,r])=>r-l>h*.032&&r-l<h*.175)
  const L=peaks[0],R=peaks.at(-1)
  if(L&&R&&L[1]<m.x&&R[0]>m.x){
   const inside=R[0]-L[1]<h*.235
   for(const k of [1,-1]){
    const [a,b]=k===1?L:R
    const inner=inside?Math.round(k===1?b+.019*h:a-.022*h):Math.round(k===1?Math.min(a+(b-a)*.55,m.x-.21*h):Math.max(a+(b-a)*.45,m.x+.21*h))
    const outer=inside?Math.round(k===1?Math.max(x,a-.029*h):Math.min(x+w,b+.096*h)):k===1?x:x+w
    const l=Math.min(inner,outer),r=Math.max(inner,outer)
    let top=Infinity,last=y
    const bottom=inside?m.neck-.067*h:y+.77*h
    for(let j=y;j<bottom;j++)for(let i=l;i<r;i++)if(p.mask[j*p.w+i]){top=Math.min(j,top);last=j}
    if(last-top>.16*h)gear['cap'+k]=[l,top,r-l,last-top+1]
   }
   if(Object.keys(gear).length===2)return gear
  }
 }
 for(const k of [1,-1]){
  const inner=Math.round(m.x-k*Math.max(m.span+H*.044,H*.193))
  const a=k===1?x:inner,b=k===1?inner:x+w
  if(b-a<.065*h||a<0||b>p.w)continue

  let lo=Infinity,hi=-1,n=0
  for(let j=y;j<y+h*.78;j++)for(let i=a;i<b;i++){
   const index=j*p.w+i
   if(!p.mask[index])continue
   n++;lo=Math.min(j,lo);hi=Math.max(j,hi)
  }
  if(lo>m.neck-.04*h||hi<m.neck+.18*h||hi-lo<h*.36||n<h*h*.019||n/(b-a)/(hi-lo+1)<.23)continue
  gear['cap'+k]=[a,lo,b-a,hi-lo+1]
 }
 return gear
}
// Work on a copy so removal never damages the reference or later retries.
export function detach(p,m,boxes,regions={}){
 const mask=p.mask.slice(),gear={},failed=[]
 const manual=Object.keys(regions).length>0
 const entries=manual?Object.entries(regions).map(([k,bits])=>[k,regionBounds(bits,p.w)]):Object.entries(boxes)
 for(const [key,bounds] of entries){
  if(!bounds)continue
  const [x,y,w,h]=bounds,H=m.floor-m.neck
  let isolated=mask
  if(manual){
   isolated=new Uint8Array(mask.length)
   for(let i=0;i<mask.length;i++)if(regions[key][i]&&p.mask[i]){
    if(!mask[i])return {p,gear:{},failed:[key],overlap:true}
    isolated[i]=1
   }
  }else if(m.detail&&h>3*w){
   // Stop at a gap before the adjacent leg or hand.
   isolated=mask.slice()
   for(let j=y;j<y+h;j++){
    let l=x+Math.floor(w*.5),r=l
    if(!mask[j*p.w+l])continue
    while(l>x&&mask[j*p.w+l-1])l--
    while(r<x+w&&mask[j*p.w+r])r++
    isolated.fill(0,j*p.w+x,j*p.w+l)
    isolated.fill(0,j*p.w+r,j*p.w+x+w)
   }
  }
  const shape=singlePart({...p,mask:isolated,bounds},'pack',0,0)[0]?.shape
  if(!shape?.skin){failed.push(key);continue}
  const inset=y+h<m.neck&&Math.abs(x+w/2-m.x)<H*.31
  gear[key]={shape,inset:manual?false:inset,size:Math.min(800,Math.max(65,Math.round(h*964/H))),lift:manual?0:Math.max(-280,Math.min(280,Math.round((m.neck-y-h/2)*964/H))),angle:0}
  if(key.startsWith('wing')&&!manual){
   // Align the hinge to the inner edge, with overlap behind the shoulder.
   const scale=964/H,side=key==='wing1'?1:-1
   const u=side===1?.92:.08
   gear[key].rootX=Math.round(Math.min(Math.abs(x+u*w-m.x)*scale,m.span*scale*.55))
   gear[key].rootY=Math.round((m.neck-y-.56*h)*scale)
  }
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)if(isolated[j*p.w+i])mask[j*p.w+i]=0
 }
 return {p:{...p,mask,priorMask:p.mask},gear,failed}
}
export function outboard(p,m,type){
 return detach(p,m,proposals(p,m,type)).gear
}
