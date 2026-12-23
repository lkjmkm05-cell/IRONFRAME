import {registerViews} from './registration.js'
import {sockets} from './crop-list.js'

// Stored on the assembly, not inferred from a preset name or file name.
export function captured(shape){
 const s=shape?.skin
 return !!(s&&!s.template&&s.W>0&&s.H>0&&s.rgba?.length===4*s.W*s.H&&shape.paths?.[0]?.length>=3)
}
export function coverage(config){
 const missing=[],review=[],direct=[]
 for(const item of sockets){
  const {name,k,key}=item,opt=config[key]
  if(!captured(opt?.shape)||opt.series==='off')missing.push(item)
  else if(config.review?.some(o=>!o.i&&o.name===name&&(!o.k||o.k===k)))review.push(item)
  else direct.push(item)
 }
 return {missing,review,direct}
}
export function photoPart(name,opt){
 if(!captured(opt?.shape))return null
 const views=Object.fromEntries(Object.entries(opt.views||{}).filter(([,v])=>captured(v)))
 const registered=registerViews(name,{...opt,views})
 const accepted=new Set(registered.map(o=>o.i))
 for(const i in views)if(!accepted.has(+i))delete views[i]
 return {...opt,views,registered,form:name==='head'||name==='chest'?'source':'free'}
}
