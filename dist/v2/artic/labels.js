// 면마다 사진을 고르되, 이웃한 면은 되도록 같은 사진을 쓰게 한다.
// 바꿔야 한다면 두 사진의 색이 비슷한 곳에서 바꾼다. 신뢰도 전파로 전체 비용을 줄인다.
const blocked=6

export function seamlessLabels({cost,near,index,labels:K,sample,strength=.9,rounds=6}){
  const faces=index.length/3,out=new Int16Array(faces).fill(-1),active=[]
  for(let f=0;f<faces;f++)for(let l=0;l<K;l++)if(cost[f*K+l]<Infinity){active.push(f);break}
  if(!active.length||K===1){for(const f of active)out[f]=0;return out}
  const usable=new Uint8Array(faces)
  for(const f of active)usable[f]=1
  // 변마다 사진 l에서 m으로 바꿀 때의 비용
  const pair=new Int32Array(faces*3).fill(-1),tables=[],colors=new Float32Array(6*K),rgb=[0,0,0]
  let edges=0
  for(const f of active)for(let k=0;k<3;k++){
    const e=near[3*f+k],g=e<0?-1:e/3|0
    if(g<0||!usable[g]||pair[3*f+k]>=0)continue
    pair[3*f+k]=pair[e]=edges++
    const seen=l=>cost[f*K+l]<Infinity||cost[g*K+l]<Infinity
    const ends=[index[3*f+k],index[3*f+(k+1)%3]]
    for(let l=0;l<K;l++)if(seen(l))ends.forEach((v,i)=>{sample(l,v,rgb);for(let c=0;c<3;c++)colors[6*l+3*i+c]=rgb[c]})
    const table=new Float32Array(K*K)
    for(let l=0;l<K;l++)for(let m=0;m<l;m++){
      let d=60
      if(seen(l)&&seen(m)){d=0;for(let c=0;c<6;c++)d+=Math.abs(colors[6*l+c]-colors[6*m+c])/6}
      table[l*K+m]=table[m*K+l]=strength*(.25+.75*Math.min(1,d/60))
    }
    tables.push(table)
  }
  const unary=(f,l)=>Math.min(blocked,cost[f*K+l]),messages=new Float32Array(faces*3*K),sum=new Float32Array(K)
  const total=f=>{
    for(let l=0;l<K;l++)sum[l]=unary(f,l)+messages[(3*f)*K+l]+messages[(3*f+1)*K+l]+messages[(3*f+2)*K+l]
  }
  for(let round=0;round<rounds;round++)for(let q=0;q<active.length;q++){
    const f=active[round%2?active.length-1-q:q]
    total(f)
    for(let k=0;k<3;k++){
      const id=pair[3*f+k]
      if(id<0)continue
      const table=tables[id],into=near[3*f+k]*K,from=(3*f+k)*K
      let least=Infinity
      for(let m=0;m<K;m++){
        let best=Infinity
        for(let l=0;l<K;l++){const c=sum[l]-messages[from+l]+table[l*K+m];if(c<best)best=c}
        messages[into+m]=best
        if(best<least)least=best
      }
      for(let m=0;m<K;m++)messages[into+m]-=least
    }
  }
  const choose=f=>{
    let best=-1
    for(let l=0;l<K;l++)if(cost[f*K+l]<Infinity&&(best<0||sum[l]<sum[best]))best=l
    return best
  }
  for(const f of active){total(f);out[f]=choose(f)}
  // 이웃의 실제 선택에 맞춰 마무리한다.
  for(let round=0;round<8;round++){
    let changed=0
    for(const f of active){
      for(let l=0;l<K;l++){
        sum[l]=cost[f*K+l]
        for(let k=0;k<3;k++)if(pair[3*f+k]>=0)sum[l]+=tables[pair[3*f+k]][l*K+out[near[3*f+k]/3|0]]
      }
      const l=choose(f)
      if(sum[l]<sum[out[f]]-1e-6){out[f]=l;changed++}
    }
    if(!changed)break
  }
  return out
}
