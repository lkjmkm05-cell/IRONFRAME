// 얼굴만 더 또렷하게 입힌다. 몸 전체의 사진 모음은 크기 제한 때문에 얼굴이 원본의 절반도 안 되므로,
// 앞쪽 사진 세 장의 얼굴 자리에서 모음과 또렷한 색의 차이만 따로 담아 셰이더에서 더한다.
import {align,at} from './closeup.js'
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const front=[1,2,8],most=768

// 사진에서 머리가 차지하는 자리. 뿔과 턱이 들어가도록 조금 넓힌다.
export function headBox(packed,labels,rig,{matrix:m,width,height}){
  const head=rig.keys.indexOf('head'),xs=[],ys=[],all=[]
  for(let f=0;f<labels.length;f++)if(labels[f]===head)for(let k=9*f;k<9*f+9;k+=3){
    const x=packed[k],y=packed[k+1],z=packed[k+2],w=m[3]*x+m[7]*y+m[11]*z+m[15]
    const X=.5*width*(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/w),Y=.5*height*(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/w)
    xs.push(X);ys.push(Y);all.push(X,Y)
  }
  if(xs.length<30)return null
  // 떠 있는 몇 점이 자리를 넓히지 않게 양 끝 1%는 뺀다.
  const ends=a=>{a.sort((p,q)=>p-q);return [a[Math.floor(.01*a.length)],a[Math.floor(.99*a.length)]]}
  const [x0,x1]=ends(xs),[y0,y1]=ends(ys),w=x1-x0,h=y1-y0
  const box={x:Math.max(0,Math.floor(x0-.3*w)),y:Math.max(0,Math.floor(y0-.15*h)),r:Math.min(width,Math.ceil(x1+.3*w)),b:Math.min(height,Math.ceil(y1+.45*h))}
  const W=box.r-box.x,H=box.b-box.y
  if(W<12||H<12)return null
  // 머리 면이 놓인 화소. 얼굴 옆의 날개와 어깨는 거리가 달라 근접 사진에서 어긋나므로 구별해 둔다.
  const on=new Uint8Array(W*H)
  for(let i=0;i<all.length;i+=6){
    const [ax,ay,bx,by,cx,cy]=all.slice(i,i+6),n=Math.min(40,Math.ceil(Math.max(Math.hypot(bx-ax,by-ay),Math.hypot(cx-ax,cy-ay),Math.hypot(cx-bx,cy-by))*1.5)+1)
    for(let p=0;p<=n;p++)for(let q=0;q<=n-p;q++){
      const x=Math.floor(ax+(bx-ax)*p/n+(cx-ax)*q/n)-box.x,y=Math.floor(ay+(by-ay)*p/n+(cy-ay)*q/n)-box.y
      if(x>=0&&y>=0&&x<W&&y<H)on[y*W+x]=1
    }
  }
  // 얼굴의 가운데와 크기. 머리로 나뉜 면에는 날개 조각이 섞이기도 하므로 목 핀에서 잰다.
  const see=y=>{const [a,,c]=rig.pins.head,w=m[3]*a+m[7]*y+m[11]*c+m[15];return [.5*width*(1+(m[0]*a+m[4]*y+m[8]*c+m[12])/w),.5*height*(1-(m[1]*a+m[5]*y+m[9]*c+m[13])/w)]}
  const y=rig.pins.head[1],mid=see(y+.055*rig.height),top=see(y+.13*rig.height)
  const face=[(mid[0]-box.x)/W,clamp((mid[1]-box.y)/H,0,1),Math.max(.1,Math.hypot(top[0]-mid[0],top[1]-mid[1])/W)]
  return {x:box.x,y:box.y,w:W,h:H,on,face}
}

// 기체 안의 색만으로 흐리게 한다. 배경색이 섞이지 않는다.
function blur(rgb,weight,w,h,r){
  const pass=(src,W,step,count,line)=>{
    const out=new Float32Array(src.length),sums=new Float32Array(W.length)
    for(let a=0;a<line;a++){
      const from=step===1?a*w:a,s=[0,0,0]
      let n=0
      const add=(i,sign)=>{const k=from+i*step;n+=sign*W[k];for(let c=0;c<3;c++)s[c]+=sign*src[3*k+c]}
      for(let i=0;i<Math.min(r,count);i++)add(i,1)
      for(let i=0;i<count;i++){
        if(i+r<count)add(i+r,1)
        if(i-r-1>=0)add(i-r-1,-1)
        const k=from+i*step
        for(let c=0;c<3;c++)out[3*k+c]=s[c]
        sums[k]=n
      }
    }
    return [out,sums]
  }
  let now=rgb.slice(),W=Float32Array.from(weight)
  for(let k=0;k<W.length;k++)for(let c=0;c<3;c++)now[3*k+c]*=W[k]
  for(let i=0;i<2;i++){
    [now,W]=pass(now,W,1,w,h);[now,W]=pass(now,W,w,h,w)
    const scale=(2*r+1)**2
    for(let k=0;k<now.length;k++)now[k]/=scale
    for(let k=0;k<W.length;k++)W[k]/=scale
  }
  for(let k=0;k<W.length;k++)for(let c=0;c<3;c++)now[3*k+c]=W[k]>1e-4?now[3*k+c]/W[k]:0
  return now
}
function read({data,width,height},x,y,out){
  const u=clamp(x-.5,0,width-1.001),v=clamp(y-.5,0,height-1.001),i=u|0,j=v|0,s=u-i,t=v-j,a=4*(j*width+i),d=4*width
  for(let c=0;c<3;c++)out[c]=(data[a+c]*(1-s)+data[a+4+c]*s)*(1-t)+(data[a+d+c]*(1-s)+data[a+d+4+c]*s)*t
}

// 한 칸을 만든다. photo는 얼굴 자리를 원본에서 오린 것, board와 place는 지금 쓰는 사진 모음과 그 안의 자리다.
// close가 있으면 정면에 맞춰 바꾸고, 맞지 않는 곳은 원본을 그대로 쓴다.
export function tile({box,photo,view,board,place,close}){
  const {width:w,height:h}=photo,n=w*h,base=new Float32Array(3*n),own=new Float32Array(3*n),inside=new Float32Array(n),p=[0,0,0]
  const kept=new Uint8Array(n),[ku,kv,bu,bv]=place,gain=view.gain??[1,1,1]
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
    const X=box.x+(x+.5)/w*box.w,Y=box.y+(y+.5)/h*box.h,q=Math.min(view.height-1,Y|0)*view.width+Math.min(view.width-1,X|0)
    read(board,(X*ku+bu)*board.width,(Y*kv+bv)*board.height,p)
    for(let c=0;c<3;c++){base[3*k+c]=p[c];own[3*k+c]=photo.data[4*k+c]*gain[c]}
    kept[k]=view.room[q]>=1?1:0
    // 윤곽 가까이와 배경색을 덜어 낸 곳은 원본에 배경이 비치므로 손대지 않는다.
    inside[k]=clamp((view.room[q]-1)/3,0,1)*clamp(1-4*view.amount[q],0,1)
  }
  const scale=w/box.w,fine=Math.max(1,Math.round(1.2*scale)),wide=Math.max(3,Math.round(14*scale))
  const low=(a,r)=>blur(a,kept,w,h,r)
  const baseLow=low(base,fine),ownLow=low(own,fine),best=new Float32Array(3*n)
  for(let k=0;k<3*n;k++)best[k]=own[k]-ownLow[k]+baseLow[k]
  let used=null
  if(close){
    // 윤곽에는 정면 사진의 배경이 한두 화소 섞인다. 배경이 다른 근접 사진과 비교할 때는 뺀다.
    const core=new Uint8Array(n),head=new Uint8Array(n)
    for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
      const X=Math.min(box.w-1,(x+.5)/w*box.w|0),Y=Math.min(box.h-1,(y+.5)/h*box.h|0),q=(box.y+Y)*view.width+box.x+X
      core[k]=view.room[q]>=3?1:0;head[k]=box.on[Y*box.w+X]
    }
    used=align({data:photo.data,width:w,height:h,kept:core,head,face:box.face},close)
    if(used.m){
      const shot=new Float32Array(3*n),trust=new Float32Array(n),found=new Uint8Array(n)
      for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
        const [u,v,sure]=at(used,(x+.5)/w,(y+.5)/h),X=u*close.width,Y=v*close.width
        if(X<1||Y<1||X>close.width-1||Y>close.height-1)continue
        read(close,X,Y,p)
        for(let c=0;c<3;c++)shot[3*k+c]=p[c]
        trust[k]=sure;found[k]=kept[k]
      }
      // 조명이 달라도 정면 사진의 밝기와 색조를 따르도록 넓게 번진 색은 정면 것을 쓴다.
      const shotLow=blur(shot,found,w,h,wide),want=low(best,wide)
      for(let k=0;k<n;k++)if(found[k])for(let c=0;c<3;c++)shot[3*k+c]+=want[3*k+c]-shotLow[3*k+c]
      // 각도가 달라 뿔이나 등 뒤의 부품이 다른 곳에 보이면 색이 어긋난다. 그런 자리는 정면 사진을 그대로 쓴다.
      const near=Math.max(2,Math.round(1.5*scale)),a=blur(shot,found,w,h,near),b=low(best,near),fit=new Float32Array(3*n)
      for(let k=0;k<n;k++)if(found[k]){
        let gap=0
        for(let c=0;c<3;c++)gap=Math.max(gap,Math.abs(a[3*k+c]-b[3*k+c]))
        const at=Math.min(box.h-1,((k/w|0)+.5)/h*box.h|0)*box.w+Math.min(box.w-1,(k%w+.5)/w*box.w|0)
        fit[3*k]=box.on[at]?clamp((75-gap)/35,0,1):0
      }
      // 근접 사진이 흐리거나 하얗게 날아간 자리는 무늬가 정면 사진보다 적다. 그때도 정면 사진을 쓴다.
      const detail=(rgb,mean,from)=>{
        const out=new Float32Array(3*n)
        for(let k=0;k<n;k++)for(let c=0;c<3;c++)out[3*k]+=Math.abs(rgb[3*k+c]-mean[3*k+c])
        return blur(out,from,w,h,2*near)
      }
      const fresh=detail(shot,a,found),plain=detail(best,b,kept)
      for(let k=0;k<n;k++)fit[3*k]*=clamp(((fresh[3*k]+1)/(plain[3*k]+1)-.6)/.3,0,1)
      const soft=blur(fit,found,w,h,near)
      for(let k=0;k<n;k++)if(found[k]){
        const X=(k%w+.5)/w,Y=((k/w|0)+.5)/h,edge=clamp(12*Math.min(X,Y,1-X,1-Y),0,1),t=trust[k]*edge*Math.min(fit[3*k],clamp(1.6*soft[3*k]-.5,0,1))
        for(let c=0;c<3;c++)best[3*k+c]+=t*(shot[3*k+c]-best[3*k+c])
      }
    }
  }
  const out=new Uint8ClampedArray(4*n)
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
    const X=(x+.5)/w,Y=(y+.5)/h,a=inside[k]*clamp(14*Math.min(X,Y,1-X,1-Y)-.3,0,1)
    for(let c=0;c<3;c++)out[4*k+c]=128+.5*a*(clamp(best[3*k+c],0,255)-base[3*k+c])
    out[4*k+3]=255
  }
  return {data:out,width:w,height:h,match:used&&(used.m?used.score:-used.score)}
}

// 칸을 가로로 늘어놓고, 사진 모음의 좌표를 칸의 좌표로 보내는 값을 함께 적는다.
export function gather(list){
  const gap=8,width=list.reduce((s,t)=>s+t.width+gap,gap),height=Math.max(...list.map(t=>t.height))+2*gap
  const data=new Uint8ClampedArray(4*width*height).fill(128)
  for(let i=3;i<data.length;i+=4)data[i]=255
  let x=gap
  const tiles=list.map(({layer,box,place:[ku,kv,bu,bv],...t})=>{
    for(let y=0;y<t.height;y++)data.set(t.data.subarray(4*y*t.width,4*(y+1)*t.width),4*((y+gap)*width+x))
    const one={layer,from:[box.x*ku+bu,box.y*kv+bv,1/(box.w*ku),1/(box.h*kv)],to:[x/width,gap/height,t.width/width,t.height/height]}
    x+=t.width+gap
    return one
  })
  return {data,width,height,tiles}
}

// 워커에서 사진 파일을 열어 얼굴 칸을 모은다. 얼굴을 찾지 못하면 null이다.
export async function faces({packed,labels,rig,views,board,files,close}){
  const list=[]
  let match=null,shot=null
  // 얼굴 사진을 읽지 못해도 정면 사진의 얼굴은 또렷하게 한다.
  const source=close&&await createImageBitmap(close).catch(()=>null)
  if(source){
    try{
      const k=Math.min(1,1600/Math.max(source.width,source.height)),width=Math.round(source.width*k),height=Math.round(source.height*k)
      const context=new OffscreenCanvas(width,height).getContext('2d',{willReadFrequently:true})
      context.imageSmoothingQuality='high';context.drawImage(source,0,0,width,height)
      shot={data:context.getImageData(0,0,width,height).data,width,height}
    }finally{source.close()}
  }
  for(const [layer,view] of views.entries()){
    if(!front.includes(view.slot)||!view.confidence||!files[layer])continue
    const box=headBox(packed,labels,rig,view)
    if(!box)continue
    const source=await createImageBitmap(files[layer])
    try{
      const kx=source.width/view.width,ky=source.height/view.height,use=view.slot===1?shot:null
      const scale=Math.min(use?1e9:kx,most/Math.max(box.w,box.h)),w=Math.round(box.w*scale),h=Math.round(box.h*scale)
      // 사진이 작아 모음보다 나을 것이 없으면 건너뛴다.
      if(!use&&kx<1.15*board.scale)continue
      const context=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true})
      context.imageSmoothingQuality='high'
      context.drawImage(source,box.x*kx,box.y*ky,box.w*kx,box.h*ky,0,0,w,h)
      const made=tile({box,photo:context.getImageData(0,0,w,h),view,board,place:board.places[layer],close:use})
      if(use)match=made.match
      list.push({layer,box,place:board.places[layer],...made})
    }finally{source.close()}
  }
  return list.length?{...gather(list),match}:match===null&&!close?null:{tiles:[],match}
}
