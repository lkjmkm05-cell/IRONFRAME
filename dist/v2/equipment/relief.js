// 방패는 판이 아니라 솟은 껍데기다. 두께 사진의 윤곽에서 긴 축을 따라 얼마나 솟았는지 읽는다.
import {bounds} from './outline.js'
import {tilt,turnMask} from './align.js'

const WALL=.02,clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
function median(list){const s=[...list].sort((a,b)=>a-b);return s[s.length>>1]}
function smooth(line,half){return line.map((_,i)=>{const r=Math.min(half,i,line.length-1-i);return median(line.slice(i-r,i+r+1))})}
// 윤곽이 볼록 껍질에서 얼마나 패였는지. 손잡이와 무장이 달린 안쪽이 바깥면보다 훨씬 울퉁불퉁하다.
function rough(line){
  const hull=[]
  line.forEach((y,x)=>{
    while(hull.length>1){const [a,b]=hull.slice(-2);if((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0])>=0)hull.pop();else break}
    hull.push([x,y])
  })
  let sum=0
  for(let k=1;k<hull.length;k++){
    const [a,b]=[hull[k-1],hull[k]]
    for(let x=a[0];x<b[0];x++)sum+=a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])-line[x]
  }
  return sum
}
// 길이를 1로 둔 높이 64개와 판 두께. 처음과 끝 중 어느 쪽이 방패 위인지는 아직 모른다.
export function profile(mask,w,h){
  const angle=tilt(mask,w,h,'blade'),t=angle?turnMask(mask,w,h,angle):{mask,width:w,height:h}
  const box=bounds(t.mask,t.width,t.height),up=[],down=[],solid=[]
  for(let x=box.left;x<box.left+box.w;x++){
    let first=-1,last=-1,count=0
    for(let y=box.top;y<box.top+box.h;y++)if(t.mask[y*t.width+x]){if(first<0)first=y;last=y;count++}
    if(first<0){up.push(up.at(-1)??0);down.push(down.at(-1)??0);solid.push(0);continue}
    up.push((box.top+box.h-first)/box.w);down.push((last+1-box.top)/box.w);solid.push(count/box.w)
  }
  const n=up.length,outer=smooth(rough(up)<=rough(down)?up:down,Math.round(n*.115))
  const near=Math.max(1,Math.round(n*.03)),far=Math.max(near+1,Math.round(n*.08))
  const a=median(outer.slice(near,far)),b=median(outer.slice(n-far,n-near))
  const edge=clamp(Math.min(median(solid.slice(near,far)),median(solid.slice(n-far,n-near))),.012,.14)
  const mid=(near+far)/2,rise=outer.map((v,x)=>Math.max(0,v-(a+(b-a)*(x-mid)/(n-1-2*mid))))
  // 바깥면이 곧으면 납작한 판이고, 굽었으면 가장자리 두께에도 능선의 높이가 들어 있다.
  const wall=Math.min(edge,WALL),bent=clamp(Math.max(...rise)/.03,0,1)
  const height=Array.from({length:64},(_,i)=>clamp(rise[Math.round(i/63*(n-1))]+bent*(edge-wall),0,.3))
  return {height,depth:wall+(1-bent)*(edge-wall)}
}

// 방패 앞면의 줄마다 좌우 끝과 폭.
function rows(mask,w,box){
  const list=[]
  for(let y=box.top;y<box.top+box.h;y++){
    let first=-1,last=-1
    for(let x=box.left;x<box.left+box.w;x++)if(mask[y*w+x]){if(first<0)first=x;last=x}
    list.push(first<0?list.at(-1)??[box.left+box.w/2,box.left+box.w/2]:[first,last+1])
  }
  return list
}
// 앞면 위의 점(중심이 0, 긴 변이 1)에서 솟은 높이를 돌려준다.
export function relief(mask,w,h,found){
  const box=bounds(mask,w,h),length=Math.max(box.w,box.h),list=rows(mask,w,box)
  const at=v=>list[clamp(Math.floor(v*box.h),0,box.h-1)],wide=v=>{const [a,b]=at(v);return (b-a)/length}
  let height=null
  if(found){
    height=found.height
    // 가장 넓은 줄에서 가장 높이 솟는다고 보고 사진의 위아래를 맞춘다.
    const score=list=>list.reduce((s,v,i)=>s+v*wide((i+.5)/64),0)
    if(score([...height].reverse())>score(height)+1e-9)height=[...height].reverse()
  }
  const sample=(x,y)=>{
    const v=clamp(.5-y*length/box.h,0,1),[a,b]=at(v),middle=(a+b)/2,half=Math.max(1,(b-a)/2)
    const slope=clamp(1-Math.abs(box.left+box.w/2+x*length-middle)/half,0,1)
    const i=v*63,k=Math.min(62,Math.floor(i))
    return {lift:slope*(height?height[k]+(i-k)*(height[k+1]-height[k]):.16*wide(v)),extra:slope*.3*wide(v)}
  }
  let peak=.5
  if(height)peak=(height.indexOf(Math.max(...height))+.5)/64
  else{let best=0;list.forEach(([a,b],i)=>{if(b-a>best){best=b-a;peak=(i+.5)/box.h}})}
  const top=box.h/length,side=box.w/length,ys=[(.5-peak)*top],xs=[0]
  for(let i=1;i<14;i++){const y=(.5-i/14)*top;if(Math.abs(y-ys[0])>.02)ys.push(y)}
  for(const q of [-.25,.25])xs.push(q*side)
  return {xs,ys,sample,depth:found?.depth??WALL}
}
// 삼각형들을 가로세로 직선으로 자른다. 맞닿은 두 삼각형은 같은 점에서 잘려 틈이 생기지 않는다.
export function slice(points,faces,{xs,ys}){
  const list=points.map(p=>[p.x,p.y])
  let current=faces.map(f=>[...f])
  for(const [axis,value] of [...ys.map(v=>[1,v]),...xs.map(v=>[0,v])]){
    const cuts=new Map(),next=[],side=i=>{const d=list[i][axis]-value;return Math.abs(d)<1e-7?0:d>0?1:-1}
    const cut=(a,b)=>{
      const key=Math.min(a,b)+','+Math.max(a,b)
      if(!cuts.has(key)){
        const p=list[Math.min(a,b)],q=list[Math.max(a,b)],t=(value-p[axis])/(q[axis]-p[axis]),r=[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]
        r[axis]=value;cuts.set(key,list.push(r)-1)
      }
      return cuts.get(key)
    }
    for(const face of current){
      const s=face.map(side)
      if(!s.includes(1)||!s.includes(-1)){next.push(face);continue}
      for(const sign of [1,-1]){
        const part=[]
        for(let i=0;i<3;i++){
          const a=face[i],b=face[(i+1)%3],u=s[i],v=s[(i+1)%3]
          if(u===sign||u===0)part.push(a)
          if(u*v<0)part.push(cut(a,b))
        }
        for(let i=1;i+1<part.length;i++)next.push([part[0],part[i],part[i+1]])
      }
    }
    current=next
  }
  return {points:list,faces:current}
}
