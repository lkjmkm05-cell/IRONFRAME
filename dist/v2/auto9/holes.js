// 배경 분리 AI가 흰 장갑 판을 배경으로 착각하면 몸을 관통하는 구멍이 된다.
// 전경에 갇힌 큰 구멍 가운데 색이 바깥 배경과 다른 것만 골라 다시 판정하게 한다.
// 배경이 그대로 비치는 틈은 색이 같아 여기서 걸러진다. smallest는 768×1024 사진에서 약 790픽셀이다.
const strange=12,smallest=1e-3
// 이보다 작은 구멍은 아래 mistaken에서 색과 경계로 가린다. 768×1024 사진에서 약 95픽셀부터 본다.
const speck=1.2e-4
// 실제 사진 세 종에서 지워진 장갑의 색은 배경과 51 이상, 바닥이 보이는 진짜 틈은 32 이하 떨어져 있었다.
const foreign=42
const middle=a=>a.sort((p,q)=>p-q)[a.length>>1]

// 전경에 갇힌 구멍. group은 화면 바깥과 이어진 배경이 2다.
function enclosed({width:w,height:h,mask},least){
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
    else if(end>=least*n)closed.push(queue.slice(0,end))
  }
  return {closed,group}
}

// 다시 볼 구멍마다 {pixels, distance}. distance는 같은 높이의 바깥 배경에서 가장 가까운 색까지의 거리다.
export function gaps(view){
  const {width:w,height:h,rgba}=view,n=w*h,{closed,group}=enclosed(view,smallest)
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

// 작은 구멍 가운데 기체를 잘못 지운 것. sure면 바로 메우고, 아니면 AI에게 다시 묻는다.
// 윤이 나는 장갑은 빛이 비친 자리가 흰 배경과 같은 색이 된다. 비친 빛은 둘레에서 서서히 밝아지고,
// 진짜 틈은 장갑의 모서리에서 색이 갑자기 바뀐다. 명암 차에 대한 비율이 비친 빛은 .20, 진짜 틈은 .34 이상이었다.
export function mistaken(view){
  const {width:w,height:h,mask,rgba}=view,n=w*h,found=[]
  const apart=(i,j)=>Math.hypot(rgba[4*i]-rgba[4*j],rgba[4*i+1]-rgba[4*j+1],rgba[4*i+2]-rgba[4*j+2])
  let backdrop
  // 사진 전체의 배경과 그 그림자에서 가장 가까운 색까지의 거리. 한두 점의 우연한 일치는 넘긴다.
  const far=i=>{
    const [r,g,b]=[rgba[4*i],rgba[4*i+1],rgba[4*i+2]],d=[]
    for(const k of backdrop){
      const R=rgba[k],G=rgba[k+1],B=rgba[k+2],shade=Math.min(1,Math.max(.35,(r*R+g*G+b*B)/(R*R+G*G+B*B||1)))
      d.push(Math.hypot(r-shade*R,g-shade*G,b-shade*B))
    }
    return d.sort((p,q)=>p-q)[d.length*.03|0]
  }
  for(const pixels of enclosed(view,speck).closed){
    if(pixels.length>=smallest*n)continue
    if(!backdrop){
      backdrop=[]
      for(let i=0;i<n;i+=Math.max(1,n/3700|0))if(!mask[i])backdrop.push(4*i)
    }
    const mean=[0,0,0],distance=[]
    for(const i of pixels)for(let k=0;k<3;k++)mean[k]+=rgba[4*i+k]/pixels.length
    for(let t=0;t<pixels.length;t+=Math.max(1,pixels.length/60|0))distance.push(far(pixels[t]))
    if(middle(distance)>foreign){found.push({pixels,sure:true});continue}
    if(Math.min(...mean)<235)continue
    const steps=[],contrast=[]
    for(const i of pixels)for(const d of [1,-1,w,-w])if(mask[i+d]){
      const x=i%w,y=i/w|0
      if(x<6||y<6||x>=w-6||y>=h-6)continue
      let most=0
      for(let k=-5;k<5;k++)most=Math.max(most,apart(i+k*d,i+(k+1)*d))
      steps.push(most);contrast.push(Math.hypot(...mean.map((v,k)=>v-rgba[4*(i+6*d)+k])))
    }
    if(!steps.length)continue
    found.push({pixels,sure:middle(steps)<.27*middle(contrast)})
  }
  return found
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
  const {width:w,mask}=view,out=mask.slice(),small=mistaken(view)
  for(const {pixels,sure} of small)if(sure)for(const i of pixels)out[i]=1
  // 배경과 같은 색인 작은 구멍은 더 확실할 때만 메운다.
  const doubts=[...gaps(view).map(g=>({...g,least:.5})),...small.filter(g=>!g.sure).map(g=>({...g,least:.9}))]
  for(const gap of doubts){
    const area=closeUp(view,gap)
    let solid=true
    for(const flip of [true,false]){
      const at=await ask(area,flip)
      const p=Array.from(gap.pixels,i=>at(i%w+.5,(i/w|0)+.5)).sort((a,b)=>a-b)
      if(p[p.length>>1]<=gap.least){solid=false;break}
    }
    if(solid)for(const i of gap.pixels)out[i]=1
  }
  return out
}
