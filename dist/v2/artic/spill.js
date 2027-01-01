// 매끈한 장갑의 가장자리에는 벽과 바닥의 색이 비치고, 윤곽 바로 안쪽에는 배경이 섞인다.
// 배경 쪽으로 기운 색 중에서 기체 안쪽에는 없는 만큼만 덜어 낸다. 안쪽에도 있는 색은 실제 부품의 색으로 본다.
const bands=12,reach=.03,least=.05

// 밝기를 뺀 색. 세 성분의 합은 0이다.
function tint(d,k,out){
  const r=d[k],g=d[k+1],b=d[k+2],sum=Math.max(90,r+g+b),mean=(r+g+b)/3
  out[0]=(r-mean)/sum;out[1]=(g-mean)/sum;out[2]=(b-mean)/sum
  return sum
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]

// 높이마다 배경색이 기운 방향. 벽과 책상의 색이 다르다.
function backdrops({photo:p,mask,width:w,height:h}){
  const sums=Array.from({length:bands},()=>[0,0,0,0]),c=[0,0,0]
  let y0=h,y1=0
  for(let i=0;i<mask.length;i++)if(mask[i]){y0=Math.min(y0,i/w|0);y1=i/w|0}
  const band=y=>Math.max(0,Math.min(bands-1,Math.floor((y-y0)/(y1-y0+1)*bands)))
  const clear=(x,y)=>{
    for(const [a,b] of [[0,0],[4,0],[-4,0],[0,4],[0,-4]]){
      const X=x+a,Y=y+b
      if(X>=0&&Y>=0&&X<w&&Y<h&&mask[Y*w+X])return false
    }
    return true
  }
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
    const u=Math.floor((x+.5)*p.scale-p.x),v=Math.floor((y+.5)*p.scale-p.y)
    if(u<0||v<0||u>=p.width||v>=p.height||!clear(x,y))continue
    tint(p.data,4*(v*p.width+u),c)
    const s=sums[band(y)]
    for(let k=0;k<3;k++)s[k]+=c[k]
    s[3]++
  }
  const all=sums.reduce((a,s)=>a.map((v,k)=>v+s[k]),[0,0,0,0])
  const list=sums.map(s=>{
    const [r,g,b,n]=s[3]<60?all:s
    if(n<60)return null
    const mean=[r/n,g/n,b/n],size=Math.hypot(...mean)
    // 검은 벽처럼 색이 없는 배경은 비쳐도 얼룩이 되지 않는다.
    return size<least?null:{axis:mean.map(v=>v/size),size}
  })
  return {list,band}
}

// 사진마다 배경색을 덜어 낸 사본, 배경이 그대로 들어온 가장자리를 뺀 전경, 덜어 낸 정도를 돌려준다.
export function cleanse(views,rooms){
  const deep=[],c=[0,0,0]
  const near=views.map(({height:h,mask,width:w})=>{
    let y0=h,y1=0
    for(let i=0;i<mask.length;i++)if(mask[i]){y0=Math.min(y0,i/w|0);y1=i/w|0}
    return Math.max(4,Math.min(30,reach*(y1-y0)))
  })
  views.forEach(({photo:p,width:w,height:h},l)=>{
    for(let y=1;y<h;y+=5)for(let x=1;x<w;x+=5)if(rooms[l][y*w+x]>near[l]){
      const u=Math.floor((x+.5)*p.scale-p.x),v=Math.floor((y+.5)*p.scale-p.y)
      if(u<0||v<0||u>=p.width||v>=p.height)continue
      tint(p.data,4*(v*p.width+u),c);deep.push([...c])
    }
  })
  // 한계를 재는 데에는 고르게 뽑은 일부면 충분하다.
  const every=Math.ceil(deep.length/6000),core=deep.filter((_,i)=>i%every===0)
  return views.map((view,l)=>{
    const {photo:p,width:w,height:h,mask}=view,{list,band}=backdrops(view),amount=new Float32Array(w*h)
    if(deep.length<200||!list.some(Boolean))return {photo:p,mask,amount}
    // 안쪽 색의 대부분이 들어오는 한계. 배경과 같은 색의 부품이 있으면 한계가 배경까지 올라가 아무것도 덜지 않는다.
    const limits=list.map(b=>b&&Math.max(0,core.map(d=>dot(d,b.axis)).sort((a,b)=>a-b)[Math.floor(.97*core.length)]))
    const data=p.data.slice(),out=mask.slice(),room=rooms[l],wall=new Uint8Array(w*h)
    const inside=(x,y)=>{
      const X=Math.floor(x),Y=Math.floor(y)
      return X<0||Y<0||X>=w||Y>=h?-1:Y*w+X
    }
    for(let v=0;v<p.height;v++)for(let u=0;u<p.width;u++){
      const y=(v+.5+p.y)/p.scale,i=inside((u+.5+p.x)/p.scale,y)
      if(i<0||!mask[i]||room[i]>near[l])continue
      const b=band(y|0),back=list[b]
      if(!back)continue
      const k=4*(v*p.width+u),sum=tint(p.data,k,c),extra=dot(c,back.axis)-limits[b],span=back.size-limits[b]
      if(extra<=0||span<.02)continue
      for(let q=0;q<3;q++)data[k+q]=p.data[k+q]-extra*sum*back.axis[q]
      const part=Math.min(1,extra/span)
      amount[i]=Math.max(amount[i],part)
      if(part>.6)wall[i]=1
    }
    // 윤곽에서부터 이어진 배경만 벗겨 낸다.
    let edge=[]
    for(let i=0;i<wall.length;i++)if(wall[i]&&room[i]<=1.5)edge.push(i)
    for(const i of edge)out[i]=0
    while(edge.length){
      const next=[]
      for(const i of edge)for(const j of [i-1,i+1,i-w,i+w])if(wall[j]&&out[j]){out[j]=0;next.push(j)}
      edge=next
    }
    return {photo:{...p,data},mask:out,amount}
  })
}
