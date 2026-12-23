import {crownField} from './crown-detail.js'
import {shells} from './silhouette.js'
import {ShapeUtils,Vector2} from './t.js'
import {atSection,thickness} from './articulation.js'
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
// Preserve notches and forks that disappear when each row is one ellipse.
export function wing(k,opt,w,h,d,skins,{point,tri,quad},part,anchor,contour=false){
 const pod=k&&opt.shape.pod,sign=k===1?-1:1
 if(pod){w=clamp(pod[0]*910,185,425);h=clamp(pod[1]*890,158,375)}
 const head=part==='head',base=anchor??(head?h-9:part?12:pod?h-96:k?h*.37:0)
 const field=head&&opt.volume?.detailDepth!==0?crownField(opt.shape.paths):null
 const chest=part==='chest',pad=!!k&&!part&&anchor==null
 const relief=(chest||pad)?(opt.join||0)*((skins[2]||skins[6])?.25:1):0
 const roll=contour&&!opt.registered?.some(v=>v.i!==4)&&!skins[2]&&!skins[6]
 const path=[],faces=[],rings=[]
 const convert=loop=>loop.map(([x,y])=>new Vector2(k===1?1-x/1000:x/1000,y/1000))
 for(const group of shells(opt.shape.paths)){
  const outer=convert(group.loop),holes=group.holes.map(convert)
  const triangles=ShapeUtils.triangulateShape(outer,holes)
  if(!triangles.length)continue
  const offset=path.length
  for(const face of triangles)faces.push(face.map(i=>i+offset))
  for(const ring of [outer,...holes]){rings.push(ring);path.push(...ring)}
 }
 if(!faces.length)return false
 const rows=skins[0].rows,profile=opt.registered?.length?null:thickness(skins)
 const flip=!!skins[0].flip!==(k===1)
 function vertex({x:u,y:v},side){
  const a=flip?1-u:u
  const [l,r]=rows?.[Math.round(v*(rows.length-1))]||[0,1]
  const ridge=clamp(1-Math.abs(2*a-l-r)/Math.max(.03,r-l),0,1)
  const scale=atSection(opt.plan?.sections?.[k],sign<0?1-u:u)
  const depth=d*(.32+.21*ridge)*(.56+.44*Math.sqrt(clamp(r-l,0,1)))*(.48+.27*atSection(profile,v)+.25*scale)
  const xyz=[(pod?sign*(w*.5-102):0)+(u-.5)*w,base-v*h,side*depth]
  if(roll){
   // Keep the original frontal outline. Round the cross-section towards
   // the spine and draw the edges back into the shell.
   const arch=Math.sqrt(ridge*(2-ridge))
   xyz[2]*=.76+.34*arch
   xyz[2]+=.055*d*arch
  }
  if(part){
   const center=Math.max(0,1-2*Math.abs(u-.5)),round=Math.sqrt(Math.max(0,4*v*(1-v)))
   const bulk=(.18+.30*Math.sqrt(ridge)*round)*d*(.72+.28*atSection(profile,v))
   const peak=head?.16:.52*(opt.volume?.prow??100)/100
   xyz[2]=side*bulk+(side>0?d*peak*center*(head?round:.75+.25*v):0)
   if(side>0&&!head)xyz[2]+=.16*d*(1-v)
  }
  if(relief){
   // Tuck the flanks back towards the socket. The frontal silhouette and
   // all source UVs stay fixed. Registered side views take precedence.
   const outer=clamp((Math.abs(2*u-1)-.46)/.54,0,1)
   const bevel=chest?outer*outer:clamp((sign*(u-.5)+.1)*1.67,0,1)
   xyz[2]*=1-relief*bevel*(chest?.32:.27)
   xyz[2]-=relief*bevel*d*(chest?.105:.08)
  }
  const thin=field?field(u,v):0
  if(head){
   const gain=thin*(opt.volume?.detailDepth??100)/100
   // Preserve the front projection. Bring both faces of a fine branch
   // towards one plane just ahead of the helmet, retaining a solid rim.
   xyz[2]+=(d*(.215+side*.038)-xyz[2])*gain
   xyz[0]*=1+((opt.volume?.maskWidth??100)/100-1)*(1-thin)
  }
  const rear=side<0&&skins[4]
  const p=rear?point(xyz,4,1-u,v):point(xyz,0,a,v)
  p.push(.8+.22*ridge,thin)
  return p
 }
 // Split shared edges identically so adjacent facets meet on the spine.
 const steps=path.length>150?(field&&path.length<650?1:0):path.length>48?1:part&&path.length<20?3:2
 function patch(a,b,c,n){
  if(n){
   const ab=a.clone().lerp(b,.5),bc=b.clone().lerp(c,.5),ca=c.clone().lerp(a,.5)
   patch(a,ab,ca,n-1);patch(ab,b,bc,n-1);patch(ca,bc,c,n-1);patch(ab,bc,ca,n-1)
  }else{
   tri(vertex(a,1),vertex(b,1),vertex(c,1))
   tri(vertex(c,-1),vertex(b,-1),vertex(a,-1),skins[4]?.96:.64)
  }
 }
 for(const [a,b,c] of faces)patch(path[a],path[b],path[c],steps)
 function rim(a,b,n){
  if(n){const m=a.clone().lerp(b,.5);rim(a,m,n-1);rim(m,b,n-1);return}
  const pts=[vertex(a,1),vertex(a,-1),vertex(b,-1),vertex(b,1)]
  const paint=point([],0,.5,.42)[1]
  let idx=b.y>a.y?2:6
  if(opt.multi&&opt.registered?.length){
   const side=(a.x+b.x)<1?2:6
   const choices=[side,(side+7)%8,(side+1)%8]
   idx=choices.find(i=>skins[i])??side
   if(skins[idx])for(const p of pts)p.view=idx
  }
  if(contour&&!skins[idx]){
   // Continue the adjacent paint around the bevel. Sample a shallow
   // strip inside the same row, never a single swatch for the whole rim.
   for(const p of pts){
    const [x,y,z]=p[0],v=clamp((base-y)/h,0,1),u=x/w+.5
    const [l,r]=rows?.[Math.round(v*(rows.length-1))]||[0,1]
    const edge=flip?1-u:u
    const inset=z>0?.105:.32
    p[1]=point([],0,edge+((l+r)/2-edge)*inset,v)[1]
    p[2]=z>0?1.19:.79
   }
   quad(...pts,.81)
   return
  }
  for(const p of pts){
   const [,y,z]=p[0]
   if(head&&!skins[idx]&&pts.every(q=>q[3]>.35)){
    // Read the local edge colour instead of painting all rims from one texel.
    const v=(base-y)/h,u=p[0][0]/w+.5
    p[1]=point([],0,flip?1-u:u,v)[1]
   }else p[1]=skins[idx]?point([],idx,.5+(idx===2?-1:1)*z/d,(base-y)/h)[1]:paint
  }
  if(relief&&!skins[idx]){
   for(const pt of pts){
    const height=clamp((base-pt[0][1])/h,0,1)
    pt[2]*=1+relief*(.18-.36*height+.21*clamp(pt[0][2]/d,-.5,.5))
   }
  }
  quad(...pts,.72)
 }
 for(const ring of rings)ring.forEach((a,i)=>rim(a,ring[(i+1)%ring.length],steps))
 return true
}
