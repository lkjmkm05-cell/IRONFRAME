// 옆 사진에서 어깨나 날개가 머리를 가리면 윤곽만으로는 머리의 앞뒤를 알 수 없어 가슴 앞부터 등까지 통째로 채워진다.
// 정면과 윗면 사진에서 머리의 자리와 크기를 재고, 보이지 않는 옆모습만 둥근 머리나 긴 머리의 틀로 채운다.
import {project,mainColour,palette,grow,enclose,keep} from './outline.js'
import {distanceImage} from '../reconstruction/visual-hull.js'
const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1]
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
// 긴 머리의 턱에서 JAW 높이까지 넓어지는 비율
const JAW=.6,jaw=t=>t<JAW?.3+.7*Math.max(0,t)/JAW:1
const at=(v,x,y,z)=>{const [u,w]=project(v,x,y,z);return [Math.floor(u),Math.floor(w)]}

// 머리의 자리와 크기. 믿을 만큼 또렷하지 않으면 null이고 모양을 바꾸지 않는다.
// frame은 {x,z,height,ground,chest}: 몸의 가운데, 키, 바닥과 허리의 높이.
// kind를 주면 재어 정하지 않고 그 틀을 쓴다.
export function measure(views,frame,kind){
  const front=views.find(v=>v.slot===1),top=views.find(v=>v.slot===9),back=views.find(v=>v.slot===5)
  if(!front||!top)return null
  const {z:z0,height:h,ground,chest}=frame
  let x0=frame.x
  const inside=(v,x,y)=>x>=0&&y>=0&&x<v.width&&y<v.height
  const index=(v,x,y,z)=>{const [u,w]=at(v,x,y,z);return inside(v,u,w)?w*v.width+u:-1}
  // 정수리: 몸 한가운데 세로줄에서 윤곽이 시작되는 높이
  const summit=()=>median([-3,-2,-1,0,1,2,3].map(d=>{
    let y=ground+1.1*h
    while(y>chest&&!front.mask[index(front,x0+.004*d*h,y,z0)])y-=.002*h
    return y
  }))
  let crown=summit()
  // 날개가 한쪽으로 치우치면 몸의 가운데도 어긋난다. 정수리 바로 아래 윤곽의 가운데로 옮긴다.
  const middles=[]
  for(let d=.02;d<.036;d+=.003){
    const reach=sign=>{let t=0;while(t<.2*h&&front.mask[index(front,x0+sign*t,crown-d*h,z0)])t+=.002*h;return t}
    const a=reach(1),b=reach(-1)
    if(a+b>.04*h&&a+b<.3*h)middles.push((a-b)/2)
  }
  if(middles.length>2&&Math.abs(median(middles))<.05*h){x0+=median(middles);crown=summit()}
  if(crown<chest+.1*h)return null
  const brow=[]
  for(let y=crown-.01*h;y>crown-.05*h;y-=.0015*h)for(let x=-.022;x<=.022;x+=.0015)brow.push(index(front,x0+x*h,y,z0))
  const main=mainColour(front,brow.filter(i=>front.mask[i]))
  if(!main||main.share<.25)return null
  const box=(v,x1,x2,y1,y2)=>{const a=at(v,x1,y2,z0),b=at(v,x2,y1,z0);return {x0:Math.min(a[0],b[0]),x1:Math.max(a[0],b[0]),y0:Math.max(1,a[1]),y1:b[1]}}
  const within=b=>(x,y)=>x>=b.x0&&x<=b.x1&&y>=b.y0&&y<=b.y1

  // 윗면: 정면의 머리 색이 몸 한가운데에서 이어지는 가장 큰 덩어리
  const seeds=[],level=crown-.03*h
  for(let z=-.16;z<=.16;z+=.002)for(let x=-.012;x<=.012;x+=.003){const i=index(top,x0+x*h,level,z0+z*h);if(i>=0)seeds.push(i)}
  const plan=(u,v)=>{ // 윗면 화소가 정수리 높이에서 가리키는 자리
    let x=x0,z=z0
    for(let t=0;t<4;t++){
      const e=.01*h,p=project(top,x,level,z),a=project(top,x+e,level,z),b=project(top,x,level,z+e)
      const A=(a[0]-p[0])/e,B=(b[0]-p[0])/e,C=(a[1]-p[1])/e,D=(b[1]-p[1])/e,q=A*D-B*C,du=u+.5-p[0],dv=v+.5-p[1]
      x+=(D*du-B*dv)/q;z+=(A*dv-C*du)/q
    }
    return [x,z]
  }
  const near=(u,v)=>{if(!inside(top,u,v))return false;const [x]=plan(u,v);return Math.abs(x-x0)<.1*h}
  const px=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),jump=Math.max(1,Math.round(px(project(top,x0,level,z0),project(top,x0+.0045*h,level,z0))))
  const survey=colours=>{
    const grown=grow(top,seeds,colours,{inside:near,jump})
    if(grown.pixels.length<40)return null
    const spot=seeds.filter(i=>grown.mask[i]),hit=new Uint8Array(top.mask.length)
    for(const i of spot)hit[i]=1
    const above=keep(grown,top.width,list=>list.reduce((n,i)=>n+hit[i],0)*Math.sqrt(list.length),jump)
    // 앞뒤로 얇게 썬 줄마다 폭을 재서 뿔처럼 가는 것은 빼고 머리 몸통만 본다.
    const slices=new Map(),bin=.006*h
    for(const i of above.pixels){
      const [x,z]=plan(i%top.width,i/top.width|0),k=Math.round((z-z0)/bin)
      if(!slices.has(k))slices.set(k,[])
      slices.get(k).push(x)
    }
    // 한가운데를 지나는 구간의 폭만 잰다.
    const gap=.006*h,rows=[...slices].map(([k,list])=>{
      list.sort((a,b)=>a-b)
      let run=null,start=list[0],last=list[0]
      for(const x of [...list.slice(1),Infinity]){
        if(x-last>gap){if(start<x0+.02*h&&last>x0-.02*h&&(!run||last-start>run[1]-run[0]))run=[start,last];start=x}
        last=x
      }
      return run&&{k,z:z0+k*bin,left:run[0],right:run[1],w:run[1]-run[0]}
    }).filter(Boolean).sort((a,b)=>b.z-a.z)
    const thick=rows.filter(r=>r.w>.018*h)
    if(thick.length<6)return null
    let stretch=[],run=[]
    for(const r of thick){
      if(run.length&&run.at(-1).k-r.k>2)run=[]
      run.push(r)
      if(run.length>stretch.length)stretch=run
    }
    const nose=stretch[0].z+bin/2,tail=stretch.at(-1).z-bin/2,length=nose-tail
    const widths=stretch.filter(r=>r.z>nose-.16*h).map(r=>r.w).sort((a,b)=>a-b),width=widths[widths.length*.75|0]
    const middle=median(stretch.filter(r=>r.z>nose-.1*h).map(r=>(r.left+r.right)/2))
    if(width<.03*h||width>.19*h||length<.035*h||Math.abs(middle-x0)>.04*h)return null
    return {above,nose,tail,length,width,middle}
  }
  const rough=survey(main.colour)
  if(!rough)return null

  // 정면: 같은 색에서 시작해 눈과 장식을 더하고 어깨로 이어지는 색은 뺀다.
  const v0=rough.width,zone=box(front,rough.middle-Math.max(.085*h,.8*v0),rough.middle+Math.max(.085*h,.8*v0),crown-2.1*v0,ground+1.15*h)
  let face=grow(front,brow,main.colour,{inside:within(zone)})
  const room=box(front,rough.middle-.85*v0,rough.middle+.85*v0,crown-2.1*v0,ground+1.15*h)
  enclose(front,face.mask,room)
  const filled=[]
  for(let y=zone.y0;y<=zone.y1;y++)for(let x=zone.x0;x<=zone.x1;x++)if(face.mask[y*front.width+x])filled.push(y*front.width+x)
  face=keep({mask:face.mask,pixels:filled},front.width,list=>list.length)
  const unit=Math.abs(project(front,rough.middle+.01*h,crown,z0)[0]-project(front,rough.middle,crown,z0)[0])/.01/h
  // 턱: 머리 가운데를 지나는 머리 색이 끝나는 줄
  const [mu]=at(front,rough.middle,crown,z0),half=Math.round(.25*v0*unit)
  // 목의 깃이나 보석도 안에 갇혀 보일 수 있어 투구와 같은 색이 끝나는 곳을 턱으로 본다.
  const helmet=grow(front,face.pixels,main.colour,{inside:(x,y)=>face.mask[y*front.width+x]>0,shade:false}).mask
  let last=0
  for(let v=zone.y0;v<=zone.y1;v++){let n=0;for(let u=mu-half;u<=mu+half;u++)n+=helmet[v*front.width+u];if(n>=.3*half)last=v}
  const [,crownV]=project(front,rough.middle,crown,z0),scale=(project(front,rough.middle,crown-.01*h,z0)[1]-crownV)/.01/h
  const chin=clamp(crown-(last-crownV)/scale,crown-1.9*v0,crown-.7*v0)
  face.mask.fill(0,(last+1)*front.width)
  // 윗면을 머리의 모든 색으로 다시 잰다. 처음 잰 것보다 터무니없이 커지면 몸까지 번진 것이다.
  const colours=palette(front,face.pixels.filter(i=>face.mask[i]),main.colour),again=colours.length>1?survey(colours):null
  const {above,nose,tail,length,width,middle}=again&&again.width<1.4*v0&&again.nose-rough.nose<.9*v0?again:rough
  const long=kind?kind==='long':length>1.9*width
  const skull=long?1.35*width:clamp(length,.8*width,1.6*width)
  // 긴 머리는 턱이 뾰족하다. 턱 옆에 비치는 가슴의 무늬는 얼굴이 아니다.
  if(long)for(let v=zone.y0;v<=last;v++){
    const t=(last-v)/Math.max(1,last-crownV),half=jaw(t)*width*.55*unit,[mid]=at(front,middle,crown-(v-crownV)/scale,z0)
    for(let u=zone.x0;u<=zone.x1;u++)if(t<JAW&&Math.abs(u-mid)>half)face.mask[v*front.width+u]=0
  }
  let behind=null
  if(back){
    const nape=[]
    for(let y=crown-.006*h;y>crown-.05*h;y-=.002*h)for(let x=-.02;x<=.02;x+=.002)nape.push(index(back,middle+x*h,y,z0))
    behind=grow(back,nape.filter(i=>i>=0),main.colour,{inside:within(box(back,middle-.1*h,middle+.1*h,chin,ground+1.15*h))}).mask
  }
  return {kind:long?'long':'round',x:middle,front:nose,back:nose-skull,tail,width,chin,crown,unit,colours,face:face.mask,behind,above:above.mask}
}

// 머리 안은 +, 밖은 -인 거리. 둥근 머리는 정수리와 뒤통수가 둥글고 목 쪽으로 좁아진다.
// 긴 머리는 얼굴 쪽만 틀을 쓰고 뒤로 뻗은 장식은 옆 사진에 보이는 윤곽을 그대로 둔다.
// skull이면 뿔과 장식을 뺀 머리 몸통만 본다.
export function shape(m,skull=false){
  const {kind,x:x0,front,back,width,chin,crown}=m,mid=(front+back)/2,half=(front-back)/2,tall=crown-chin,w=width/2
  return (x,y,z)=>{
    const t=clamp((y-chin)/tall,0,1)
    // 이마가 가장 앞으로 나오고 턱은 조금 들어간다.
    const dome=t>.55?Math.max(.3,(1-((t-.55)/.5)**2.6)**(1/2.4)||0):1
    const ahead=half*(t>.55?dome:.84+.16*Math.sin(Math.PI*clamp(t/.9,0,.5)/1)),astern=half*(t>.45?dome:.62+.38*Math.sin(Math.PI*t/.9))
    const dz=z-mid,a=dz>0?ahead:astern,u=Math.abs(x-x0)/(1.12*w),v=Math.abs(dz)/a
    const r=(Math.min(u,4)**2.5+Math.min(v,20)**2.5)**(1/2.5)
    const body=(1-r)*Math.min(a,1.12*w)
    if(skull)return body
    // 머리 몸통 밖으로 뻗은 뿔과 볼 장식은 둥글게 깎지 않고 머리의 앞뒤 안에만 둔다.
    const fin=Math.min(front+.12*width-z,z-back,Math.max(Math.abs(x-x0)-w,y-crown))
    // 긴 머리의 뒤는 장식으로 그대로 이어진다.
    return Math.max(body,fin,kind==='long'?mid-z:-Infinity)
  }
}
const soft=(image,stride,u,v)=>{
  const a=Math.floor(u),b=Math.floor(v),fx=u-a,fy=v-b,j=a+b*stride,k=j+stride
  return (image[j]*(1-fx)+image[j+1]*fx)*(1-fy)+(image[k]*(1-fx)+image[k+1]*fx)*fy
}
// 비스듬한 사진에서 머리가 보이는 화소와 그 화소에서 머리까지의 거리. 그보다 앞은 비어 있다.
function glimpse(view,{size,extent},m){
  const {matrix:q,width:w,height:h}=view
  if(!q[3]&&!q[7]&&!q[11])return null // 거리를 알 수 없는 카메라
  const step=2*extent/(size-1),near=new Float32Array(w*h).fill(Infinity),n=v=>clamp(Math.floor((v+extent)/step),0,size-1)
  const skull=shape(m,true),reach=.6*m.width
  for(let k=n(m.back);k<=n(m.front)+1;k++)for(let j=n(m.chin+.3*(m.crown-m.chin));j<=n(m.crown);j++)for(let i=n(m.x-reach);i<=n(m.x+reach);i++){
    const x=i*step-extent,y=j*step-extent,z=k*step-extent
    if(skull(x,y,z)<0)continue
    const [u,v,d]=project(view,x,y,z),r=Math.ceil(.6*Math.hypot(...[0,1].map(t=>project(view,x,y+step,z)[t]-[u,v][t])))
    for(let b=Math.max(0,Math.round(v)-r);b<=Math.min(h-1,Math.round(v)+r);b++)for(let a=Math.max(0,Math.round(u)-r);a<=Math.min(w-1,Math.round(u)+r);a++)near[b*w+a]=Math.min(near[b*w+a],d)
  }
  const seeds=[]
  for(let i=0;i<near.length;i++)if(near[i]<Infinity)seeds.push(i)
  const seen=grow(view,seeds,m.colours[0],{inside:(x,y)=>near[y*w+x]<Infinity,shade:false})
  // 어깨가 대부분 가린 사진은 머리와 같은 색의 다른 부품을 본 것일 수 있어 쓰지 않는다.
  if(seen.pixels.length<.42*seeds.length)return null
  const only=keep(seen,w,list=>list.length)
  return {view,near,mask:distanceImage({...view,mask:only.mask})}
}
// 격자에서 머리 앞을 가린 덩어리와 뒤통수에 붙은 덩어리를 깎는다. 값의 단위는 사진의 화소다.
export function carveHead(field,{size,extent},views,m){
  const step=2*extent/(size-1),inside=shape(m),front=views.find(v=>v.slot===1),back=views.find(v=>v.slot===5)
  const fm=distanceImage({...front,mask:m.face}),bm=back&&m.behind?distanceImage({...back,mask:m.behind}):null
  const look=(image,v,x,y,z)=>{
    const [u,w]=project(v,x,y,z)
    return u<0||w<0||u>=v.width-1||w>=v.height-1?-9:soft(image,v.width+2,u+.5,w+.5)
  }
  const gap=.012*(m.crown-m.chin)/.1,lo=v=>Math.max(1,Math.floor((v+extent)/step)),hi=v=>Math.min(size-2,Math.ceil((v+extent)/step))
  const slants=views.filter(v=>v.slot===2||v.slot===8).map(v=>glimpse(v,{size,extent},m)).filter(Boolean)
  // 턱 앞을 수평으로 자르면 어느 사진에도 제대로 보이지 않는 턱이 생긴다. 앞으로 갈수록 낮아지게 깎는다.
  const lean=.7,start=m.front-.15*m.width,edge=(x,y,z)=>m.unit*(m.chin-lean*clamp(z-start,0,.09)-y)/Math.hypot(1,lean)
  let cut=0
  for(let k=1;k<size-1;k++)for(let j=lo(m.chin-.09*lean);j<size-1;j++)for(let i=lo(m.x-3.2*m.width);i<=hi(m.x+3.2*m.width);i++){
    const n=(k*size+j)*size+i
    if(field[n]<=-3)continue
    const x=i*step-extent,y=j*step-extent,z=k*step-extent
    const ledge=edge(x,y,z)
    if(ledge>=field[n])continue
    const own=y<m.chin?-99:m.unit*inside(x,y,z),wide=Math.abs(x-m.x)>1.6*m.width
    const f=wide?-99:look(fm,front,x,Math.max(y,m.chin+.06*(m.crown-m.chin)),z)
    // 정면에서 머리로 보이지 않는 곳은 어깨나 날개다.
    let stay=Math.max(own,-f-2.5,ledge)
    const behind=m.kind==='long'?-99:m.unit*(m.back-gap-z)
    // 뒤에서 봐도 머리가 보이면 머리 뒤는 비어 있다. 다른 색이 가리면 등짐이다.
    if(!wide&&behind>-9){
      const b=!bm?9:-look(bm,back,x,y,z)-1
      stay=Math.max(stay,Math.min(behind,b))
    }
    for(const {view,near,mask} of slants){
      const [u,v,d]=project(view,x,y,z),deep=near[Math.floor(v)*view.width+Math.floor(u)]
      if(deep<Infinity&&d<deep)stay=Math.min(stay,Math.max(own,-look(mask,view,x,y,z)-1,m.unit*(d-deep+1.5*step),ledge))
    }
    if(stay<field[n]){if(field[n]>0&&stay<=0)cut++;field[n]=stay}
  }
  return cut
}

// 머리를 잴 기준이 되는 몸의 가운데와 키를 격자에서 바로 잰다.
export function bodyFrame(field,{size,extent}){
  const step=2*extent/(size-1),rows=new Uint32Array(size)
  for(let n=0;n<field.length;n++)if(field[n]>0)rows[(n/size|0)%size]++
  const low=rows.findIndex(n=>n>0),high=rows.findLastIndex(n=>n>0)
  if(low<0)return null
  const xs=[],zs=[],tall=high-low
  for(let j=low+Math.round(.35*tall);j<=low+Math.round(.55*tall);j+=2){
    let left=size,right=-1,back=size,front=-1
    for(let k=0;k<size;k++)for(let i=0;i<size;i++)if(field[(k*size+j)*size+i]>0){left=Math.min(left,i);right=Math.max(right,i)}
    if(right<0)continue
    const x=(left+right)/2;xs.push(x)
    for(let k=0;k<size;k++)for(let i=Math.floor(x-.04*tall);i<=x+.04*tall;i++)if(field[(k*size+j)*size+i]>0){back=Math.min(back,k);front=Math.max(front,k)}
    if(front>=0)zs.push((back+front)/2)
  }
  if(!zs.length)return null
  return {x:median(xs)*step-extent,z:median(zs)*step-extent,ground:low*step-extent,height:tall*step,chest:(low+.45*tall)*step-extent}
}
// 얼굴 앞으로 채워진 두께. 옆 사진에 머리가 잘 보인 로봇은 거의 없다.
function bulge(field,{size,extent},m){
  const step=2*extent/(size-1),n=v=>clamp(Math.round((v+extent)/step),0,size-1),depth=[]
  for(let j=n(m.chin+.05*(m.crown-m.chin));j<=n(m.chin+.7*(m.crown-m.chin));j++)for(let i=n(m.x-.4*m.width);i<=n(m.x+.4*m.width);i++){
    let k=size-1
    while(k>0&&field[(k*size+j)*size+i]<=0)k--
    depth.push(k*step-extent-m.front)
  }
  // 뺨과 턱처럼 일부만 튀어나와도 알아보게 많이 나온 쪽을 본다.
  return depth.sort((a,b)=>a-b)[depth.length*.8|0]
}
// choice: auto는 필요할 때만 종류를 골라 쓰고, round와 long은 그 틀을 쓰고, none은 쓰지 않는다.
// 깎았으면 머리의 자리와 쓴 틀을 돌려준다.
export function mouldHead(field,grid,views,choice='auto'){
  if(choice==='none')return null
  const frame=bodyFrame(field,grid),chosen=choice==='auto'?undefined:choice
  const m=frame&&measure(views,frame,chosen)
  if(!m||!chosen&&bulge(field,grid,m)<.2*m.width)return null
  if(!carveHead(field,grid,views,m))return null
  const {kind,x,front,back,width,chin,crown}=m // 사진 크기의 자료는 넘기지 않는다
  return {kind,x,front,back,width,chin,crown}
}
