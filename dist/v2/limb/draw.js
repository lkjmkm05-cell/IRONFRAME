// 사진 위의 팔 선을 고치는 계산. 화면은 auto/arms.js가 맡는다.
// mask와 allow는 화소마다 0 또는 1이고, allow 밖(배경)은 칠해지지 않는다.
import {inside} from '../artic/areas.js'

// points를 잇는 굵은 선을 칠하거나(value 1) 지운다(0). 바뀐 화소가 있으면 true.
export function stroke(mask,{width,height,allow},points,radius,value){
  let changed=false
  points.forEach((b,n)=>{
    const a=points[Math.max(0,n-1)],dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy
    const x0=Math.max(0,Math.floor(Math.min(a[0],b[0])-radius)),x1=Math.min(width-1,Math.ceil(Math.max(a[0],b[0])+radius))
    const y0=Math.max(0,Math.floor(Math.min(a[1],b[1])-radius)),y1=Math.min(height-1,Math.ceil(Math.max(a[1],b[1])+radius))
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const i=y*width+x,t=length?Math.max(0,Math.min(1,((x+.5-a[0])*dx+(y+.5-a[1])*dy)/length)):0
      if(mask[i]===value||value&&!allow[i]||Math.hypot(x+.5-a[0]-t*dx,y+.5-a[1]-t*dy)>radius)continue
      mask[i]=value;changed=true
    }
  })
  return changed
}

// 둘러 그린 선의 안쪽만 남긴 새 mask. 안에 기체가 거의 없으면 null이다.
export function enclose({width,height,allow},points,least=60){
  if(points.length<3)return null
  const mask=new Uint8Array(width*height),hit=inside(points)
  let count=0
  for(let i=0;i<mask.length;i++)if(allow[i]&&hit(i%width+.5,(i/width|0)+.5)){mask[i]=1;count++}
  return count<least?null:mask
}

// 팔의 상자가 화면에 여유 있게 들어오는 배율과 위치
export function frame([x0,y0,x1,y1],w,h,margin=.12){
  const bw=Math.max(1,x1-x0),bh=Math.max(1,y1-y0),scale=Math.min(w/(bw*(1+2*margin)),h/(bh*(1+2*margin)))
  return {scale,x:w/2-scale*(x0+x1)/2,y:h/2-scale*(y0+y1)/2}
}
