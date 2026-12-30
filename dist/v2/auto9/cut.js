// Flood the background inward from the image frame. Smooth regions and
// defocused objects are cheap to cross, hard silhouette edges are expensive.
function distance({width:w,height:h,rgba:p}){
  const n=w*h, cost=new Float32Array(n)
  cost.fill(1e6)
  const dx=new Float32Array(n),dy=new Float32Array(n)
  function edge(i,j){
    const r=p[i]-p[j],g=p[i+1]-p[j+1],b=p[i+2]-p[j+2]
    const contrast=Math.max(0,Math.sqrt((r*r+g*g+b*b)/3)-3)
    return contrast*contrast
  }
  for(let i=0;i<n;i++){
    if(i<w||i>=n-w||!((i+1)%w)||!(i%w))cost[i]=0
    const j=i*4
    if(i>0)dx[i]=edge(j,j-4)
    if(i>=w)dy[i]=edge(j,j-w*4)
  }
  for(let step=0;step<4;step++){
    for(let i=w;i<n;i++)cost[i]=Math.min(cost[i],cost[i-1]+dx[i],cost[i-w]+dy[i])
    for(let i=n-w-1;i>=0;i--)cost[i]=Math.min(cost[i],cost[i+1]+dx[i+1],cost[i+w]+dy[i+w])
  }
  return cost
}
function largest(input,w){
  const q=new Int32Array(input.length),mask=new Uint8Array(input.length)
  const adj=[1,-1,w,-w,w+1,w-1,-w+1,-w-1]
  let best=0,start=0,tail=0
  for(let k=0;k<input.length;k++)if(input[k]){
    input[k]=0
    const begin=tail;q[tail++]=k
    for(let i=begin;i<tail;i++){
      const j=q[i]
      for(let t=0;t<8;t++){
        const a=j+adj[t]
        if(input[a]){q[tail++]=a;input[a]=0}
      }
    }
    if(tail-begin>best){best=tail-begin;start=begin}
  }
  for(let i=0;i<best;i++)mask[q[start+i]]=1
  return mask
}
export function morph(mask,w,r,fill){
  const n=mask.length,t=new Uint8Array(n)
  for(const type of fill?[1,0]:[0,1]){
    for(let i=r;i<n-r;i++){
      t[i]=1-type
      for(let x=i-r;x<=i+r;x++)if(mask[x]===type){t[i]=type;break}
    }
    for(let i=r*w;i<n-r*w;i++){
      mask[i]=1-type
      for(let x=i-r*w;x<=i+r*w;x+=w)if(t[x]===type){mask[i]=type;break}
    }
  }
  return mask
}
function process(image,review) {
  const {rgba:p,width:w,height:h}=image
  const n=w*h,d=distance(image)
  let u=0,v=0,L=0,L2=0,samples=0
  for(let i=0;i<n;i+=3){
    if(i%w>w*.13&&i%w<w*.87)continue
    u+=p[i*4]-p[i*4+1];v+=p[i*4+1]-p[i*4+2]
    const light=p[i*4]+p[i*4+1]+p[i*4+2]
    L+=light;L2+=light*light;samples++
  }
  const m=Math.hypot(u,v)
  const uniform=L2*samples<1.02*L*L
  const sat=m/Math.max(1,L)
  u/=m||1;v/=m||1
  const mask=new Uint8Array(n),prob=image.prob
  const support=prob&&morph(prob.map(x=>+(x>60)),w,6,true)
  for(let i=0;i<n;i++){
    const j=i*4,a=p[j]-p[j+1],b=p[j+1]-p[j+2]
    const x=a*u+b*v,y=Math.abs(a*v-b*u)
    const brightness=p[j]+p[j+1]+p[j+2]
    const base=sat*brightness
    // Estimate the prevailing background hue from the two outer strips.
    // Suppress confident background in gaps, even when the network bridges it.
    const likeFrame=x>Math.max(9,base*(uniform?.84:1.26))&&y<x*.46+3&&x>brightness*.066
    if(likeFrame&&(uniform||!prob||prob[i]<170||brightness>390))continue
    const vivid=Math.hypot(a,b)>24&&x<1
    if(prob){
      if(prob[i]>105||support[i]||prob[i]>15&&d[i]>6||d[i]>15&&vivid)mask[i]=1
    }else if(d[i]>1.8||vivid||brightness>620)mask[i]=1
  }
  morph(mask,w,prob?2:4,true)
  const result=largest(review?mask.slice():mask,w)
  // Small voids surrounded by foreground are often glare on an armour plate.
  const background=largest(result.map(x=>1-x),w)
  const q=new Int32Array(n)
  for(let i=0;i<n;i++)if(!background[i]&&!result[i]){
    q[0]=i;background[i]=1
    let end=1
    for(let j=0;j<end;j++){
      const t=q[j]
      for(const k of [t-1,t+1,t-w,t+w]){
        if(k>=0&&k<n&&!background[k]&&!result[k]){q[end++]=k;background[k]=1}
      }
    }
    if(end<n*.002)for(let j=0;j<end;j++)result[q[j]]=1
  }
  review?.(image,result,mask,d)
  return result
}
export function cut(images,review){return images.map(image=>process(image,review))}
