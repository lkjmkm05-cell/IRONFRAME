import {ShapeUtils,Vector2} from '../../t.js'
import {slice} from './relief.js'

export function bounds(mask,w,h){
  let left=w,right=0,top=h,bottom=0,count=0
  for(let i=0;i<w*h;i++)if(mask[i]){
    const x=i%w,y=Math.floor(i/w)
    left=Math.min(left,x);right=Math.max(right,x)
    top=Math.min(top,y);bottom=Math.max(bottom,y);count++
  }
  if(count<12||left===right||top===bottom)throw Error('부품을 찾지 못했습니다. 배경과 다른 색으로 옆면을 찍어 주세요.')
  return {left,top,w:right-left+1,h:bottom-top+1}
}

// 색을 읽을 픽셀의 번호. 윤곽에 걸친 픽셀은 배경색이 섞여 있어, rim만큼 안쪽의 가장 가까운 색을 쓴다.
// rim보다 얇아 안쪽이 없는 부분은 그 자리의 색을 그대로 둔다.
export function inward(mask,w,h,rim=3){
  const from=new Int32Array(w*h).fill(-1),depth=new Uint8Array(w*h)
  const near=(i,visit)=>{const x=i%w;if(x)visit(i-1);if(x<w-1)visit(i+1);if(i>=w)visit(i-w);if(i<w*(h-1))visit(i+w)}
  let core=[]
  for(let i=0;i<w*h;i++)if(mask[i]){
    let edge=i%w===0||i%w===w-1||i<w||i>=w*(h-1)
    near(i,j=>{if(!mask[j])edge=true})
    if(edge){depth[i]=1;core.push(i)}
  }
  for(let d=2;d<=rim;d++){
    const next=[]
    for(const i of core)near(i,j=>{if(mask[j]&&!depth[j]){depth[j]=d;next.push(j)}})
    core=next
  }
  let wave=[]
  for(let i=0;i<w*h;i++)if(mask[i]&&!depth[i]){from[i]=i;wave.push(i)}
  const spread=steps=>{
    for(let d=0;d<steps&&wave.length;d++){
      const next=[]
      for(const i of wave)near(i,j=>{if(from[j]<0){from[j]=from[i];next.push(j)}})
      wave=next
    }
  }
  spread(2*rim)
  wave=[]
  for(let i=0;i<w*h;i++){if(from[i]<0&&mask[i])from[i]=i;if(from[i]>=0)wave.push(i)}
  spread(4)
  for(let i=0;i<w*h;i++)if(from[i]<0)from[i]=i
  return from
}

// 전경 픽셀의 바깥 모서리를 한 방향으로 돈다. 대각선으로만 닿은 두 픽셀은 각자 닫는다.
function contours(mask,w,h){
  const stride=w+1,edges=new Map()
  let count=0
  function add(a,dir){
    edges.set(a,(edges.get(a)||0)|(1<<dir))
    if(++count>160000)throw Error('윤곽이 너무 복잡합니다. 단색 배경에서 다시 찍어 주세요.')
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,p=y*stride+x
    if(!mask[i])continue
    if(y===0||!mask[i-w])add(p,0)
    if(x===w-1||!mask[i+1])add(p+1,1)
    if(y===h-1||!mask[i+w])add(p+stride+1,2)
    if(x===0||!mask[i-1])add(p+stride,3)
  }
  const loops=[],steps=[1,stride,-1,-stride]
  while(edges.size){
    const start=edges.keys().next().value,ring=[]
    let p=start,d=0
    do{
      ring.push(new Vector2(p%stride,Math.floor(p/stride)))
      const mask=edges.get(p)
      const next=[(d+1)%4,d,(d+3)%4,(d+2)%4].find(k=>mask&(1<<k))
      if(next===undefined)throw Error('윤곽이 이어지지 않습니다. 사진을 확인해 주세요.')
      const left=mask^(1<<next)
      if(left)edges.set(p,left)
      else edges.delete(p)
      d=next;p+=steps[d]
    }while(p!==start)
    loops.push(ring)
  }
  return loops.sort((a,b)=>Math.abs(ShapeUtils.area(b))-Math.abs(ShapeUtils.area(a)))
}

function reduceRing(points,tolerance){
  let mid=1
  for(let i=2;i<points.length;i++)if(points[i].distanceToSquared(points[0])>points[mid].distanceToSquared(points[0]))mid=i
  const n=points.length,keep=new Set([0,mid]),stack=[[0,mid],[mid,n]]
  while(stack.length){
    const [lo,hi]=stack.pop(),a=points[lo],b=points[hi%n]
    const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy
    let best=tolerance*tolerance,pick=-1
    for(let i=lo+1;i<hi;i++){
      const x=points[i].x-a.x,y=points[i].y-a.y,t=l?Math.min(1,Math.max(0,(x*dx+y*dy)/l)):0
      const d=(x-t*dx)**2+(y-t*dy)**2
      if(d>best){best=d;pick=i}
    }
    if(pick!==-1){keep.add(pick);stack.push([lo,pick],[pick,hi])}
  }
  return points.filter((_,i)=>keep.has(i))
}
function inside(p,ring){
  let yes=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j]
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes
  }
  return yes
}

// shape를 주면 앞뒤 면을 잘게 나눠 솟은 높이를 함께 돌려준다. 좌표 자체는 평평하게 두고 붙일 때 더한다.
export function outline(mask,w,h,type,thin,shape){
  const box=bounds(mask,w,h),loops=contours(mask,w,h),outer=loops[0]
  const holes=loops.slice(1).filter(r=>ShapeUtils.area(r)<0&&inside(r[0],outer))
  const length=Math.max(box.w,box.h)
  const depth=thin??({blade:.045,gun:.12,shield:.06})[type]
  if(!(depth>0&&depth<=1))throw Error('얇은 쪽 사진에서 두께를 읽지 못했습니다.')
  for(let tolerance=.6;tolerance<8;tolerance*=1.5){
    const rings=[outer,...holes].map(r=>{
      const reduced=reduceRing(r,tolerance)
      // 작은 구멍도 최소한 원래 경계로 남긴다.
      return (reduced.length>=3?reduced:r).map(v=>new Vector2((v.x-box.left-box.w/2)/length,(box.top+box.h/2-v.y)/length)).reverse()
    })
    const corners=rings.flat()
    if(4*corners.length+4*holes.length-4>4000)continue
    let points=corners,faces=ShapeUtils.triangulateShape(rings[0],rings.slice(1))
    if(shape){
      const cut=slice(corners,faces,shape)
      points=cut.points.map(([x,y])=>new Vector2(x,y));faces=cut.faces
    }
    const n=points.length
    const position=[],uv=[],indices=[]
    for(const z of [depth/2,-depth/2])for(const p of points){
      position.push(p.x,p.y,z)
      uv.push(.5+p.x*length/box.w,.5+p.y*length/box.h)
    }
    for(const [a,b,c] of faces)indices.push(a,b,c)
    for(const [a,b,c] of faces)indices.push(c+n,b+n,a+n)
    // 한 면만 쓰는 모서리가 가장자리다. 그 방향을 따라 옆면을 세운다.
    const rim=new Map()
    for(const f of faces)for(let k=0;k<3;k++){
      const a=f[k],b=f[(k+1)%3]
      if(!rim.delete(b*n+a))rim.set(a*n+b,[a,b])
    }
    for(const [a,b] of rim.values())indices.push(a,a+n,b,b,a+n,b+n)
    if(indices.length/3>4000)continue
    // 삼각 분할기가 생략한 모서리까지 확인한 뒤에만 양면을 붙인다.
    const unmatched=new Map(),seen=new Set()
    for(let i=0;i<indices.length;i+=3)for(let k=0;k<3;k++){
      const a=indices[i+k],b=indices[i+(k+1)%3],key=a*2*n+b
      if(seen.has(key))throw Error('윤곽이 겹쳤습니다. 부품만 또렷하게 찍어 주세요.')
      seen.add(key)
      if(!unmatched.delete(b*2*n+a))unmatched.set(key,true)
    }
    const raised=shape?points.map(p=>shape.sample(p.x,p.y)):null,twice=k=>Float32Array.from([...raised,...raised],v=>v[k])
    if(!unmatched.size&&faces.length)return {...(raised?{lift:twice('lift'),extra:twice('extra')}:{}),position:new Float32Array(position),uv:new Float32Array(uv),
      indices:new Uint16Array(indices),cap:faces.length*3,box,depth,holes:holes.length}
  }
  throw Error('닫힌 모양을 만들지 못했습니다. 배경과 부품 사이를 띄우고 다시 찍어 주세요.')
}
