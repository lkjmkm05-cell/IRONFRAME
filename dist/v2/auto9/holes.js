// 배경 분리 AI가 흰 장갑 판을 배경으로 착각하면 몸을 관통하는 구멍이 된다.
// 전경에 갇힌 큰 구멍 가운데 색이 바깥 배경과 다른 것만 골라 다시 판정하게 한다.
// 배경이 그대로 비치는 틈은 색이 같아 여기서 걸러진다. smallest는 768×1024 사진에서 약 790픽셀이다.
const strange=12,smallest=1e-3

// 다시 볼 구멍마다 {pixels, distance}. distance는 같은 높이의 바깥 배경에서 가장 가까운 색까지의 거리다.
export function gaps({width:w,height:h,mask,rgba}){
  const n=w*h,group=new Uint8Array(n),queue=new Int32Array(n),closed=[]
  for(let start=0;start<n;start++){
    if(mask[start]||group[start])continue
    let end=1,open=false
    queue[0]=start;group[start]=1
    for(let t=0;t<end;t++){
      const i=queue[t],x=i%w
      if(!x||x===w-1||i<w||i>=n-w)open=true
      for(const k of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(k>=0&&k<n&&!mask[k]&&!group[k]){group[k]=1;queue[end++]=k}
    }
    if(open)for(let t=0;t<end;t++)group[queue[t]]=2
    else if(end>=smallest*n)closed.push(queue.slice(0,end))
  }
  return closed.map(pixels=>{
    const top=Math.max(0,(pixels.reduce((a,i)=>Math.min(a,i),n)/w|0)-20)
    const bottom=Math.min(h,(pixels.reduce((a,i)=>Math.max(a,i),0)/w|0)+20)
    const backdrop=[]
    for(let y=top;y<bottom;y+=2)for(let x=0;x<w;x+=2)if(group[y*w+x]===2)backdrop.push(4*(y*w+x))
    if(!backdrop.length)return {pixels,distance:Infinity}
    const skip=Math.max(1,backdrop.length/600|0),pick=Math.max(1,pixels.length/60|0),near=[]
    for(let t=0;t<pixels.length;t+=pick){
      const i=4*pixels[t],d=[]
      for(let j=0;j<backdrop.length;j+=skip){
        const k=backdrop[j]
        d.push(Math.hypot(rgba[i]-rgba[k],rgba[i+1]-rgba[k+1],rgba[i+2]-rgba[k+2]))
      }
      // 한두 점의 우연한 일치는 넘긴다.
      near.push(d.sort((a,b)=>a-b)[d.length*.03|0])
    }
    return {pixels,distance:near.sort((a,b)=>a-b)[near.length>>1]}
  }).filter(g=>g.distance>strange)
}

// 구멍을 가운데 두고 기체 키의 55%를 담는 정사각형. 확대하면 넓은 흰 판도 무엇의 일부인지 드러난다.
export function closeUp({width:w,mask},{pixels}){
  const top=mask.indexOf(1)/w|0,bottom=mask.lastIndexOf(1)/w|0,size=.55*(bottom-top)
  let x=0,y=0
  for(const i of pixels){x+=i%w+.5;y+=(i/w|0)+.5}
  return {x:x/pixels.length-size/2,y:y/pixels.length-size/2,width:size,height:size}
}

// ask(area,flip)은 그 영역을 다시 판정해 (x,y)의 전경 확률을 주는 함수를 돌려준다.
// 바로 본 것과 좌우로 뒤집어 본 것이 모두 기체라고 할 때만 메운다. 진짜 틈을 메우는 쪽이 더 큰 잘못이다.
export async function mend(view,ask){
  const {width:w,mask}=view,out=mask.slice()
  for(const gap of gaps(view)){
    const area=closeUp(view,gap)
    let solid=true
    for(const flip of [true,false]){
      const at=await ask(area,flip)
      const p=Array.from(gap.pixels,i=>at(i%w+.5,(i/w|0)+.5)).sort((a,b)=>a-b)
      if(p[p.length>>1]<=.5){solid=false;break}
    }
    if(solid)for(const i of gap.pixels)out[i]=1
  }
  return out
}
