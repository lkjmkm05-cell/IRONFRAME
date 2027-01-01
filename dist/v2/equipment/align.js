// 찍은 방향을 사용자가 외우지 않아도 되도록, 부품을 반듯하게 돌리고 뒷면의 뒤집힌 방향을 찾는다.
import {bounds} from './outline.js'

// 긴 축을 칼·총은 가로로, 방패는 세로로 놓는 회전각. 가장 적게 도는 쪽을 골라 찍은 방향을 되도록 지킨다.
export function tilt(mask,w,h,type){
  let n=0,mx=0,my=0
  for(let i=0;i<w*h;i++)if(mask[i]){n++;mx+=i%w;my+=Math.floor(i/w)}
  if(!n)return 0
  mx/=n;my/=n
  let xx=0,yy=0,xy=0
  for(let i=0;i<w*h;i++)if(mask[i]){const x=i%w-mx,y=Math.floor(i/w)-my;xx+=x*x;yy+=y*y;xy+=x*y}
  const spread=Math.hypot(xx-yy,2*xy),long=xx+yy+spread,short=Math.max(1e-9,xx+yy-spread)
  // 둥근 방패처럼 긴 쪽이 뚜렷하지 않으면 그대로 둔다.
  if(long/short<1.7)return 0
  let angle=(type==='shield'?Math.PI/2:0)-.5*Math.atan2(2*xy,xx-yy)
  // 정확히 세로로 세워 찍은 칼은 위쪽 끝이 오른쪽으로 가게 돌린다.
  while(angle>Math.PI/2+1e-3)angle-=Math.PI
  while(angle<=-Math.PI/2+1e-3)angle+=Math.PI
  // 총은 손잡이 때문에 긴 축이 총열과 어긋난다. 90도 단위로만 돌린다.
  if(type==='gun')angle=Math.round(angle/(Math.PI/2))*Math.PI/2
  return Math.abs(angle)<.009?0:angle
}

export function turnedSize(w,h,angle){
  const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle))
  return {width:Math.ceil(w*c+h*s-1e-6),height:Math.ceil(w*s+h*c-1e-6)}
}
// 그림은 캔버스로 같은 각도만큼 돌린다. 두 변환의 중심과 방향이 같아야 한다.
export function turnMask(mask,w,h,angle){
  const {width,height}=turnedSize(w,h,angle),out=new Uint8Array(width*height),c=Math.cos(angle),s=Math.sin(angle)
  const at=(x,y)=>x>=0&&y>=0&&x<w&&y<h?mask[y*w+x]:0
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const dx=x+.5-width/2,dy=y+.5-height/2,sx=c*dx+s*dy+w/2-.5,sy=-s*dx+c*dy+h/2-.5
    const ix=Math.floor(sx),iy=Math.floor(sy),u=sx-ix,v=sy-iy
    const value=(1-v)*((1-u)*at(ix,iy)+u*at(ix+1,iy))+v*((1-u)*at(ix,iy+1)+u*at(ix+1,iy+1))
    out[y*width+x]=value>=.5?1:0
  }
  return {mask:out,width,height}
}

// 뒤집은 사진은 좌우나 위아래 중 하나가 거울처럼 바뀐다. 앞면 윤곽과 더 잘 겹치는 쪽을 쓴다.
export function facing(front,back){
  const a=bounds(front.mask,front.width,front.height),b=bounds(back.mask,back.width,back.height),n=128
  const read=({mask,width},box,u,v)=>mask[(box.top+Math.min(box.h-1,Math.floor(v*box.h)))*width+box.left+Math.min(box.w-1,Math.floor(u*box.w))]
  const score=(mx,my)=>{
    let both=0,any=0
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const u=(i+.5)/n,v=(j+.5)/n,p=read(front,a,u,v),q=read(back,b,mx?1-u:u,my?1-v:v)
      both+=p&q;any+=p|q
    }
    return both/any
  }
  const across=score(true,false),over=score(false,true)
  return across>=over?{mx:true,my:false,score:across}:{mx:false,my:true,score:over}
}

// 뒷면을 앞면과 견줄 때 몇 도의 기울기 차이는 돌려서 맞춘다. 가늘고 긴 총은 4도만 달라도 거의 겹치지 않는다.
export function facingTurn(front,back,reach=10){
  // 각도를 찾을 때는 줄인 그림으로도 충분하다.
  const small=({mask,width,height})=>{
    const k=Math.max(1,Math.floor(Math.max(width,height)/340)),w=Math.floor(width/k),h=Math.floor(height/k),out=new Uint8Array(w*h)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)out[y*w+x]=mask[(y*k+(k>>1))*width+x*k+(k>>1)]
    return {mask:out,width:w,height:h}
  }
  const a=small(front),b=small(back)
  let best={angle:0,score:facing(a,b).score+.02}
  for(let d=-reach;d<=reach;d++)if(d){
    const angle=d*Math.PI/180,{score}=facing(a,turnMask(b.mask,b.width,b.height,angle))
    if(score>best.score)best={angle,score}
  }
  return best.angle
}

// 총에서 좁게 튀어나온 손잡이를 찾아 잡을 자리, 총구 방향, 위아래를 정한다. 뚜렷하지 않으면 null이다.
export function gunHold(mask,w,h){
  const box=bounds(mask,w,h),L=box.w,half=Math.round(.0575*L)
  if(L<1.2*box.h||half<2)return null
  const find=top=>{
    // 열마다 총이 그쪽으로 뻗은 길이. 좁은 봉우리만 남도록 넓은 부분을 뺀다.
    const reach=Array.from({length:L},(_,x)=>{
      for(let y=0;y<box.h;y++)if(mask[(box.top+(top?y:box.h-1-y))*w+box.left+x])return box.h-y
      return 0
    })
    const pass=(list,pick)=>list.map((_,x)=>{
      let v=list[x]
      for(let i=Math.max(0,x-half);i<=Math.min(L-1,x+half);i++)v=pick(v,list[i])
      return v
    })
    const wide=pass(pass(reach,Math.min),Math.max),list=[]
    for(let x=0;x<L;x++){
      let from=x,peak=0,base=0
      while(x<L&&reach[x]-wide[x]>.03*L){if(reach[x]-wide[x]>peak){peak=reach[x]-wide[x];base=wide[x]}x++}
      if(peak<.045*L||x-from<.02*L||from===0||x>=L)continue
      const v=(box.h-base-peak/2)/box.h
      list.push({u:(from+x)/2/L,v:top?v:1-v,peak})
    }
    return list
  }
  const below=find(false),above=find(true),sum=list=>list.reduce((s,g)=>s+g.peak,0)
  const turn=sum(above)>sum(below),list=turn?above:below
  if(!list.length||Math.max(sum(above),sum(below))<1.6*Math.min(sum(above),sum(below)))return null
  // 손잡이는 개머리판 쪽에 모여 있고, 맨 뒤의 것을 잡는다.
  const center=sum(list.map(g=>({peak:g.u*g.peak})))/sum(list)
  if(Math.abs(center-.5)<.06)return null
  const spot=({u,v})=>({u,v}),grips={right:spot(list[0]),left:spot(list.at(-1))},flip=center>.5
  return {flip,turn,grips,...grips[flip?'left':'right']}
}

// 긴 변에 대한 두께. 방패의 손잡이나 칼의 코등이처럼 튀어나온 곳은 빼고 판의 두께를 읽는다.
export function thickness(mask,w,h,type){
  const angle=tilt(mask,w,h,'blade'),t=angle?turnMask(mask,w,h,angle):{mask,width:w,height:h}
  const box=bounds(t.mask,t.width,t.height),columns=[]
  for(let x=box.left;x<box.left+box.w;x++){
    let count=0
    for(let y=box.top;y<box.top+box.h;y++)count+=t.mask[y*t.width+x]
    columns.push(count)
  }
  columns.sort((a,b)=>a-b)
  const [least,most]={blade:[.012,.09],gun:[.05,.3],shield:[.03,.14]}[type]
  return Math.min(most,Math.max(least,columns[Math.floor(columns.length*(type==='gun'?.5:.3))]/box.w))
}
