// 사진이 바뀌는 경계의 밝기 단차를 없앤다. 꼭짓점과 사진의 짝마다 배율(로그)을 두고,
// 경계에서는 두 사진의 색이 같아지고 조각 안에서는 배율이 천천히 변하도록 최소제곱으로 푼다.
// 무늬는 그대로 두고 넓은 명암만 옮긴다.
const stiff=10,anchor=2e-3,limit=.4,tint=.12

// uses[v]: 꼭짓점 v에 닿은 면들이 쓰는 사진. sample(l,v,out): 그 자리의 색.
export function levels({index,label,uses,sample}){
  const slots=new Map(),span=label.reduce((m,l)=>Math.max(m,l),0)+1
  const key=(v,l)=>v*span+l
  uses.forEach((list,v)=>{for(const l of list)if(!slots.has(key(v,l)))slots.set(key(v,l),slots.size)})
  const n=slots.size,links=[],seams=[]
  const near=Array.from({length:n},()=>[]),owner=new Int32Array(n)
  slots.forEach((i,k)=>{owner[i]=Math.floor(k/span)})
  for(let f=0;f<label.length;f++)if(label[f]>=0)for(let k=0;k<3;k++){
    const a=slots.get(key(index[3*f+k],label[f])),b=slots.get(key(index[3*f+(k+1)%3],label[f]))
    links.push(a,b);near[a].push(b);near[b].push(a)
  }
  // 한 점의 색은 정렬 오차에 흔들리므로 같은 사진을 쓰는 이웃과 평균한다.
  const rgb=[0,0,0]
  const tone=(l,i)=>{
    const sum=[0,0,0],ring=[i,...near[i]]
    for(const j of ring){sample(l,owner[j],rgb);for(let c=0;c<3;c++)sum[c]+=rgb[c]/ring.length}
    return sum
  }
  uses.forEach((list,v)=>{
    const own=[...new Set(list)]
    if(own.length<2)return
    const tones=own.map(l=>tone(l,slots.get(key(v,l))))
    for(let a=0;a<own.length;a++)for(let b=0;b<a;b++){
      if(Math.min(...tones[a],...tones[b])<16)continue
      const d=tones[a].map((x,c)=>Math.log(tones[b][c]/x)),mean=(d[0]+d[1]+d[2])/3
      // 밝기만 다른 같은 재질일 때 맞춘다. 색조가 다르면 서로 다른 부품이다.
      const w=Math.max(0,1-Math.max(...d.map(x=>Math.abs(x-mean)))/.3)*Math.max(0,1-Math.abs(mean)/1.1)
      if(w>0)seams.push([slots.get(key(v,own[a])),slots.get(key(v,own[b])),w,d])
    }
  })
  const gain=new Float32Array(3*n)
  if(!seams.length)return {at:()=>-1,gain}
  const diagonal=new Float64Array(n).fill(anchor)
  for(let e=0;e<links.length;e+=2){diagonal[links[e]]+=stiff;diagonal[links[e+1]]+=stiff}
  for(const [a,b,w] of seams){diagonal[a]+=w;diagonal[b]+=w}
  const times=(x,out)=>{
    for(let i=0;i<n;i++)out[i]=diagonal[i]*x[i]
    for(let e=0;e<links.length;e+=2){const a=links[e],b=links[e+1];out[a]-=stiff*x[b];out[b]-=stiff*x[a]}
    for(const [a,b,w] of seams){out[a]-=w*x[b];out[b]-=w*x[a]}
  }
  for(let c=0;c<3;c++){
    const x=new Float64Array(n),r=new Float64Array(n),p=new Float64Array(n),q=new Float64Array(n)
    for(const [a,b,w,d] of seams){r[a]+=w*d[c];r[b]-=w*d[c]}
    let rho=0
    for(let i=0;i<n;i++){p[i]=r[i]/diagonal[i];rho+=r[i]*p[i]}
    const stop=rho*1e-8
    for(let step=0;step<400&&rho>stop;step++){
      times(p,q)
      let pq=0
      for(let i=0;i<n;i++)pq+=p[i]*q[i]
      const alpha=rho/pq
      let next=0
      for(let i=0;i<n;i++){x[i]+=alpha*p[i];r[i]-=alpha*q[i];next+=r[i]*r[i]/diagonal[i]}
      const beta=next/rho
      for(let i=0;i<n;i++)p[i]=r[i]/diagonal[i]+beta*p[i]
      rho=next
    }
    for(let i=0;i<n;i++)gain[3*i+c]=x[i]
  }
  // 넓은 조각의 한쪽 경계만으로 정한 배율은 지나칠 수 있다. 밝기와 색조를 따로 제한한다.
  const clamp=(x,most)=>Math.max(-most,Math.min(most,x))
  for(let i=0;i<gain.length;i+=3){
    const mean=(gain[i]+gain[i+1]+gain[i+2])/3,shade=clamp(mean,limit)
    for(let c=0;c<3;c++)gain[i+c]=shade+clamp(gain[i+c]-mean,tint)
  }
  return {at:(l,v)=>slots.get(key(v,l))??-1,gain}
}
