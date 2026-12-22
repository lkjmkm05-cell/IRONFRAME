import {forAssembly} from './profile-cut.js'
import {slotKey} from './ownership.js'
import {extract,reflect} from './reconstruct.js'
const rgb=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))
const gap=(i,j)=>Math.min(Math.abs(i-j),8-Math.abs(i-j))
const accessories=new Set(['blade','pack'])
function usable(o){
 const m=o.measure
 if(!m||accessories.has(o.name))return true
 return m.fill>(o.name==='head'?.19:.30)&&Math.min(m.width,m.height)>.027&&m.width/m.height>.14&&m.width/m.height<4
}
export function references(views,index){
 const refs=new Map()
 for(const key of Object.keys(views).sort((a,b)=>gap(a,index)-gap(b,index))){
  for(const o of views[key]){
   if(!o.measure||!usable(o)||accessories.has(o.name))continue
   for(const k of o.k?[o.k]:[0,1,-1]){
    const id=slotKey(o.name,k)
    if(!refs.has(id))refs.set(id,{...o.measure,rgb:rgb(o.shape.color),item:o,index:+key})
   }
  }
 }
 return refs
}
function fit(o,i){
 if(!o.measure||accessories.has(o.name))return o
 const {width,height}=o.measure
 const near=o.k===(i===1||i===3?1:-1)
 const perspective=i%2&&o.k?(near?1.04:.89):1
 return {...o,shape:{...o.shape,relativeHeight:height,autoFit:[width/height,perspective]}}
}
export function reconcile(raw,partial=false){
 const views={},issues=[]
 for(const [key,list] of Object.entries(raw)){
  const i=+key,others={...raw};delete others[key]
  const refs=references(others,i),out=[]
  for(const o of list){
   const ref=refs.get(slotKey(o.name,o.k))
   let bad=!usable(o)
   if(i%2&&ref&&o.measure){
    const {width,height,fill}=o.measure
    const dist=Math.hypot(...rgb(o.shape.color).map((v,k)=>v-ref.rgb[k]))
    const ratio=width*height/(ref.width*ref.height)
    bad ||= ratio<.32||ratio>3.1||fill<ref.fill*.51||
     (o.name!=='head'&&dist>140&&(ratio<.72||fill<.68||['core','fist','upper'].includes(o.name)))
   }
   if(!bad){out.push(fit(o,i));continue}
   issues.push({i,name:o.name,k:o.k})
   if(!partial&&ref&&i%2){
    // A frontal plate is already the renderer's fallback. Use its silhouette
    // in photo coordinates for an occluded diagonal, without stretching it.
    const r=ref.item
    const mirror=ref.index===0?o.k===1:ref.index===4?false:(ref.index<4)!==(i<4)
    out.push(fit({...r,k:o.k,shape:{...(mirror?reflect(r.shape):r.shape),borrowed:true}},i))
   }
  }
  // A hidden limb can have no pixels at all. Only the full assembly can
  // borrow a missing plate, never a targeted part update.
  if(!partial&&i%2)for(const ref of raw[0]||[]){
   if(accessories.has(ref.name)||!usable(ref)||list.some(o=>o.name===ref.name&&o.k===ref.k))continue
   issues.push({i,name:ref.name,k:ref.k})
   out.push(fit({...ref,shape:{...(ref.k===1?reflect(ref.shape):ref.shape),borrowed:true}},i))
  }
  if(out.length)views[i]=out
 }
 return {views,issues}
}
export function buildViews(sources,include,partial){
 const raw={}
 // Establish front/rear and side references before interpreting oblique views.
 for(const i of [0,4,2,6,1,7,3,5]){
  if(!sources[i])continue
  const {p,m}=sources[i]
  raw[i]=extract(p,forAssembly(m,sources[0]?.m),include,references(raw,i))
  // Tall shoulder pods project behind the head in profile. Do not
  // automatically create a second pair of wings from that same region.
  if(!partial&&sources[0]?.m.wide&&i&& !raw[0]?.some(o=>o.name==='pack'))
   raw[i]=raw[i].filter(o=>o.name!=='pack')
 }
 return reconcile(raw,partial)
}
