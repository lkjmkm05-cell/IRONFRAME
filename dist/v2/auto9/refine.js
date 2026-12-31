import {cut,morph} from './cut.js'

function median(values){
  const sorted=values.slice().sort((a,b)=>a-b)
  return (sorted[sorted.length>>1]+sorted[(sorted.length-1)>>1])/2
}

function bounds(mask,w){
  const top=Math.floor(mask.indexOf(1)/w),bottom=Math.floor(mask.lastIndexOf(1)/w)
  return {top,bottom,span:top<0?0:bottom-top+1}
}

// Test each island independently. A detached part needs both an edge
// separating it from the frame and support near the original subject.
// Never draw a bridge to an accepted island.
function islands(bits,w,anchor,prob,d){
  if(!bits.includes(1))return {kept:bits,count:0,substantial:0}
  const q=new Int32Array(bits.length),near=new Uint8Array(bits.length)
  const radius=Math.ceil(Math.sqrt(bits.length)*.06)
  let end=0
  for(let i=0;i<bits.length;i++)if(anchor[i]){q[end++]=i;near[i]=1}
  const area=end
  const adj=[-1,1,-w,w]
  let start=0
  for(let pass=0;pass<radius;pass++){
    const stop=end
    while(start<stop){
      const j=q[start++]
      for(const step of adj){
        const k=j+step
        if(near[k]!==0||Math.abs(k%w-j%w)>1)continue
        near[k]=1;q[end++]=k
      }
    }
  }
  const kept=new Uint8Array(bits.length)
  let count=0,substantial=0
  for(let i=0;i<bits.length;i++)if(bits[i]){
    q[0]=i;bits[i]=0;end=1
    let shared=0,close=0,edge=0,salient=0
    for(let t=0;t<end;t++){
      const j=q[t]
      shared+=anchor[j];close+=near[j]
      if(d[j]>1)edge++
      if(prob?.[j]>128)salient++
      for(const step of adj){
        const k=j+step
        if(!bits[k]||Math.abs(k%w-j%w)>1)continue
        bits[k]=0;q[end++]=k
      }
    }
    if(end<Math.max(9,area*.003)||!close)continue
    if(!shared&&(edge<.6*end||salient<.2*end))continue
    if(!shared)count++
    if(shared>.02*area)substantial++
    for(let t=0;t<end;t++)kept[q[t]]=1
  }
  return {kept,count,substantial}
}

// A backdrop can change from wall to floor. Compare to both margins
// of the same scanline, including chromatic as well as luminance edges.
function contrast({width:w,height:h,rgba:p}){
  const bits=new Uint8Array(w*h)
  const strip=Math.max(1,Math.floor(w*.06))
  for(let y=0;y<h;y++){
    const row=y*w
    const bg=[0,1,2].map(k=>{
      const a=[]
      for(let x=0;x<strip;x+=2)a.push(p[(row+x)*4+k],p[(row+w-x-1)*4+k])
      return median(a)
    })
    for(let j=row;j<row+w;j++){
      bits[j]=Math.max(Math.abs(p[4*j]-bg[0]),Math.abs(p[4*j+1]-bg[1]),Math.abs(p[4*j+2]-bg[2]))
    }
  }
  return bits
}

function pinched(mask,revised,w){
  // A cut eliminating most of an entire cross-section is unsafe.
  for(let i=0;i<mask.length;i+=w){
    let before=0,after=0
    for(let j=i;j<i+w;j++){before+=mask[j];after+=revised[j]}
    if(before>w*.10&&after<before*.20)return true
  }
  return false
}

function inspect(image,mask,raw,d){
  const {width:w,prob}=image
  const {top,bottom,span}=bounds(mask,w)
  let lower=0,flat=0
  const debris=new Uint8Array(mask.length)
  for(let j=Math.floor((bottom-.30*span)*w);j<mask.length;j++)if(mask[j]){
    lower++
    if(d[j]<.5&&!(prob?.[j]>=240))flat++
  }
  for(let i=0;i<mask.length;i++)debris[i]=raw[i]&&!mask[i]
  const parts=islands(debris,w,mask,prob,d)
  return {top,bottom,span,flat:flat/Math.max(1,lower),parts}
}

// Only remove patches which can be traced to the exterior. This keeps
// enclosed armour details even if their shade matches the background.
function clearGround(mask,ground,w,r){
  morph(ground,w,2*r,false)
  morph(ground,w,2*r,true)
  const queue=new Int32Array(mask.length)
  let end=0
  for(let j=0;j<mask.length;j++){
    if(!mask[j]&&ground[j]){queue[end++]=j;ground[j]=0}
  }
  const adj=[-1,1,-w,w]
  for(let i=0;i<end;i++){
    const j=queue[i]
    for(const step of adj){
      const k=j+step
      if(!ground[k]||Math.abs(k%w-j%w)>1)continue
      ground[k]=mask[k]=0
      queue[end++]=k
    }
  }
}

// The orbit protocol has an upright ring followed by an overhead view.
// A short overhead silhouette is expected and has no ground baseline.
export function cutNine(images,hasTop=true){
  const observations=[]
  const masks=cut(images,(image,mask,raw,d)=>{
    const obs=inspect(image,mask,raw,d)
    observations.push({...obs,d})
  })
  const ring=hasTop?observations.slice(0,-1):observations
  const ref=median(ring.map(o=>o.span))
  const baseline=median(ring.map(o=>o.top))
  const audits=observations.map(({top,bottom,span,flat,parts,d},i)=>{
    const mask=masks[i],image=images[i],{width:w,prob}=image
    const short=i<ring.length&&span<ref*.75
    const floor=i<ring.length&&flat>.20
    const flags=[]
    if(short)flags.push(top>baseline+.16*ref?'상체 누락 의심':'전경 높이 부족')
    if(floor)flags.push('바닥 유입 의심')
    let added=0,removed=0
    const result=mask.slice()
    let uncertain=false
    if(short||floor){
      const diff=contrast(image)
      const r=Math.max(1,Math.round(w*.004))
      const proposal=mask.slice(),ground=new Uint8Array(mask.length)
      for(let j=0;j<mask.length;j++){
        const y=Math.floor(j/w)
        if(floor&&y>bottom-.48*span){
          const open=y>bottom-.36*span&&d[j]<1&&!(prob?.[j]>=248)
          if(open||diff[j]<17)ground[j]=1
        }
        if(short&&d[j]>.25&&(y<top+.13*ref||prob?.[j]>15||d[j]>5&&diff[j]>24)){
          proposal[j]=1
        }
      }
      if(floor)clearGround(proposal,ground,w,r)
      morph(proposal,w,r,false)
      const review=islands(proposal,w,mask,prob,d)
      // Broad low-contrast armour may resemble the ground. Do not
      // amputate an intact extremity based on colour alone.
      if(floor&&(review.substantial>1||pinched(mask,review.kept,w)))uncertain=true
      else result.set(review.kept)
    }
    for(let j=0;j<mask.length;j++){
      if(parts.kept[j])result[j]=1
      if(mask[j]<result[j])added++
      if(mask[j]>result[j])removed++
    }
    const after=bounds(result,w).span
    const unresolved=!after||i<ring.length&&after<ref*.75
    masks[i]=result
    return {flags,span,after,flat,added,removed,detached:parts.count,uncertain,unresolved}
  })
  return {masks,audits}
}
