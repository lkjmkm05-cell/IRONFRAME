const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const mid=a=>a.sort((x,y)=>x-y)[a.length>>1]
function strips(p,y,l,r){
 const out=[]
 for(let x=Math.max(0,Math.round(l));x<Math.min(p.w,r);){
  if(!p.mask[y*p.w+x]){x++;continue}
  const start=x
  while(x<Math.min(p.w,r)&&p.mask[y*p.w+x])x++
  const w=x-start
  if(w<2)continue
  const rgb=[0,0,0]
  for(let i=start;i<x;i++)for(let k=0;k<3;k++)rgb[k]+=p.raw.data[4*(y*p.w+i)+k]/w
  out.push({x:(start+x)/2,w,rgb,y})
 }
 return out
}
// Follow each gauntlet down to its cuff. Penalize abrupt jumps to a sword or hip.
export function wrists(p,m){
 const H=m.floor-m.neck,D=m.hip-m.neck
 return (m.side?[0]:[-1,1]).map(s=>{
  const base=m.side?.96:.91,rows=[],gap=Math.max(2,Math.round(.036*D))
  let x=m.x+s*1.3*m.span
  const axis=m.x+(m.index===6?-1:1)*.027*H
  const l=m.side?axis-.028*H:m.x+(s===1?.78*m.span:s===-1?-m.span-.215*H:-.1*H)
  const r=m.side?axis+.028*H:m.x+(s===-1?-.78*m.span:s===1?m.span+.215*H:.1*H)
  for(let y=Math.round(m.neck+.62*D);y<m.neck+1.24*D;y++){
   const score=a=>Math.abs(a.x-x)-.38*Math.min(a.w,.09*H)
   const row=strips(p,y,l,r).filter(a=>a.w>.015*H).sort((a,b)=>score(a)-score(b))[0]
   if(row&&Math.abs(row.x-x)<.105*H){x=row.x;rows.push(row)}
   else rows.push(null)
  }
  let best=17,result={x:m.x+s*m.span*1.35,v:base}
  for(let i=gap;i<rows.length-gap;i++){
   const a=rows[i-gap],b=rows[i+gap],c=rows[i]
   if(!a||!b||!c||Math.abs(a.x-b.x)>.073*H)continue
   const v=(c.y-m.neck)/D
   if(Math.abs(v-base)<.005&&best===17)result.x=c.x
   if(v<.73||v>(m.side?1.06:1.12))continue
   const seam=Math.max(0,1-2*c.w/(a.w+b.w))
   const contrast=Math.hypot(...a.rgb.map((n,k)=>n-b.rgb[k]))
   const score=seam*175+Math.min(90,contrast)-Math.abs(v-base)*180
   if(score>best){best=score;result={x:c.x,v}}
  }
  if(!m.side){
   const d=Math.round(D*.21),i=Math.round(m.neck+result.v*D)-Math.round(m.neck+.62*D)
   const before=rows[i-d],near=rows[i-gap]
   if(before&&near&&d>gap)result.slope=clamp((before.x-near.x)/(d-gap),-.48,.48)
  }
  return result
 })
}
// Require two tall, inward-sloping outer strips. Measure only the exposed
// section above the helmet, then continue each strip to its own shoulder.
export function fins(p,m,crown){
 const top=p.bounds[1],H=m.floor-m.neck,L=crown-top
 if(m.side||L<.095*H)return null
 const pair=[]
 for(const s of [-1,1]){
  const sample=[]
  for(let y=top;y<crown;y++){
   const a=strips(p,y,m.x+(s<0?-.29:.065)*H,m.x+(s<0?-.065:.29)*H)
    .filter(a=>a.w>.008*H&&a.w<.071*H).sort((a,b)=>s*(b.x-a.x))[0]
   if(a)sample.push(a)
  }
  if(sample.length<L*.65)return null
  const n=Math.floor(sample.length*.3),first=sample.slice(0,n),last=sample.slice(-n)
  const mean=(a,k)=>a.reduce((v,r)=>v+r[k],0)/a.length
  const slope=(mean(last,'x')-mean(first,'x'))/(mean(last,'y')-mean(first,'y'))
  const x=mean(first,'x')-slope*(mean(first,'y')-top),w=mid(last.map(a=>a.w))
  if(-s*slope<.09||-s*slope>.86||s*(x-m.x)<.10*H)return null
  if(sample.filter(a=>Math.abs(x+slope*(a.y-top)-a.x)<w*.6).length<L*.56)return null
  const color='#'+[0,1,2].map(k=>Math.round(mid(sample.map(a=>a.rgb[k]))).toString(16).padStart(2,'0')).join('')
  pair.push({x,slope,w,top,color})
 }
 return pair
}
