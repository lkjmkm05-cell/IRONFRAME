// Compact section tables, calculated once at import. The top silhouette
// determines how quickly an outboard panel tapers towards its tip.
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
function median(a){
 a.sort((x,y)=>x-y)
 return a.length?a[a.length>>1]:0
}
function relative(a){
 const base=median(a.filter(v=>v>0))
 return a.map(v=>v&&base?clamp(v/base,.52,1.43):1)
}
export function shoulderSections(p,up){
 const [x,y,w,h]=p.bounds,res={}
 for(const k of [1,-1]){
  const depths=[]
  for(let i=0;i<=12;i++){
   const col=x+Math.round((.5-k*(up?-1:1)*(.115+i*.03))*(w-1))
   const values=[]
   for(let c=col-2;c<=col+2;c++){
    if(c<x||c>=x+w)continue
    let length=0,max=0
    for(let j=y;j<y+h;j++){
     length=p.mask[j*p.w+c]?length+1:0
     max=Math.max(max,length)
    }
    if(max>=3)values.push(max)
   }
   depths.push(median(values))
  }
  res[k]=relative(depths)
 }
 return res
}
export function atSection(row,t){
 if(!row?.length)return 1
 const f=clamp(t,0,1)*(row.length-1),j=Math.floor(f)
 return row[j]+(f-j)*((row[j+1]??row[j])-row[j])
}
// Measure the nearby limb only. A long row crossing the tail or the
// opposite leg is not a reliable estimate of the armour thickness.
export function wideSections(sources){
 const result={}
 for(const i of [2,6]){
  const p=sources[i]?.p
  if(!p)continue
  const [x,y,w,h]=p.bounds
  for(const [name,start,end] of [['cap',.04,.345],['upper',.31,.46],['lower',.46,.645],['thigh',.565,.715],['shin',.715,.93]]){
   const a=[]
   for(let j=0;j<=12;j++){
    const cy=y+Math.floor((start+(end-start)*j/12)*h),samples=[]
    for(let r=cy-2;r<=cy+2;r++){
     let len=0,largest=0
     for(let c=x;c<x+w;c++){
      len=p.mask[r*p.w+c]?len+1:0
      largest=Math.max(len,largest)
     }
     if(largest>.025*h&&largest<.32*h)samples.push(largest)
    }
    a.push(median(samples))
   }
   if(a.filter(Boolean).length>=6)result[name+(i===2?1:-1)]=relative(a)
  }
 }
 return result
}
// In a side shot the rear and front edges jointly define the slice width.
// Normalise against the socket's median to avoid counting absolute scale twice.
export function thickness(skins){
 const rows=[],seen=new Set()
 for(const i of [2,6,1,7,3,5]){
  const s=skins[i]
  if(!s?.rows?.length||seen.has(s.rgba)||s.W/s.H>1.95)continue
  seen.add(s.rgba)
  const widths=Array.from({length:13},(_,j)=>{
   const center=Math.round(j*(s.H-1)/12)
   return median(s.rows.slice(Math.max(0,center-2),center+3).filter(Boolean).map(([a,b])=>b-a))
  })
  if(widths.filter(v=>v>.09).length>=8)rows.push({weight:i%2?.24:1,values:relative(widths)})
 }
 const total=rows.reduce((n,o)=>n+o.weight,0)
 return Array.from({length:13},(_,j)=>1+rows.reduce((n,o)=>n+o.weight*(o.values[j]-1),0)/Math.max(1,total))
}
