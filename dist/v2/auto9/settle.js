// 사진마다 자세나 생김새가 조금씩 다르면 카메라만 옮겨서는 윤곽이 맞지 않고, 겹치지 않는 손발이 깎여 나간다.
// 그림으로 만든 사진, 좌우를 뒤집은 사진, 찍는 사이에 관절이 움직인 사진이 그렇다.
// 서로 어긋난 만큼 사진을 부드럽게 밀어 한 물체의 윤곽이 되게 한다. 카메라는 그대로 둔다.
import {camera,distanceField,rays,sample,witness} from './orbit.js'

const LONG=512,NODES=40,REACH=.032,MOST=.06 // 계산할 크기, 변형 격자, 함께 움직이는 반지름과 가장 큰 이동(높이에 대한 비)

function shrink(v){
  const scale=Math.min(1,LONG/Math.max(v.width,v.height)),w=Math.round(v.width*scale),h=Math.round(v.height*scale),mask=new Uint8Array(w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)mask[y*w+x]=v.mask[Math.floor((y+.5)*v.height/h)*v.width+Math.floor((x+.5)*v.width/w)]
  return {mask,w,h}
}
// 격자에 둔 이동량을 화소 자리에서 읽는다. x와 y는 0~1이다.
function shift(D,x,y,out){
  const a=Math.max(0,Math.min(NODES-1.001,x*(NODES-1))),b=Math.max(0,Math.min(NODES-1.001,y*(NODES-1))),i=a|0,j=b|0,f=a-i,g=b-j
  for(let k=0;k<2;k++){
    const at=(p,q)=>D[2*(q*NODES+p)+k]
    out[k]=(at(i,j)*(1-f)+at(i+1,j)*f)*(1-g)+(at(i,j+1)*(1-f)+at(i+1,j+1)*f)*g
  }
  return out
}
// 이동량은 높이에 대한 비라서 크기가 다른 그림에도 그대로 쓴다.
function warpMask({mask,w,h},D){
  const out=new Uint8Array(w*h),d=[0,0]
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    shift(D,(x+.5)/w,(y+.5)/h,d)
    const u=Math.floor(x+.5-d[0]*h),v=Math.floor(y+.5-d[1]*h)
    if(u>=0&&v>=0&&u<w&&v<h)out[y*w+x]=mask[v*w+u]
  }
  return out
}
function points(mask,w,pass,many){
  const edge=[],inner=[]
  for(let i=0;i<mask.length;i++)if(mask[i]){
    if(!mask[i-1]||!mask[i+1]||!mask[i-w]||!mask[i+w])edge.push(i)
    else if((i%w+31*(i/w|0))%23===0)inner.push(i)
  }
  const pick=(list,n)=>Array.from({length:Math.min(n,list.length)},(_,q)=>list[Math.floor((q+(pass*.618)%1)*list.length/Math.min(n,list.length))])
  return [...pick(edge,many),...pick(inner,many/2)]
}

// solved에 없는 사진은 건드리지 않는다. 돌려주는 views는 윤곽과 색을 함께 옮긴 것이고, moved는 사진마다 가장 크게 옮긴 비율이다.
export function settle(views,solved,{rounds=14,progress}={}){
  const use=views.flatMap((v,i)=>v&&solved[i]?[i]:[]),small=use.map(i=>shrink(views[i])),{w,h}=small[0]
  const cams=use.map(i=>camera(solved[i].params,views[i].focal,w,h)),fields=use.map(()=>new Float32Array(2*NODES*NODES))
  const store=cams.map(()=>({})),history=[]
  for(let pass=0;pass<rounds;pass++){
    const masks=small.map((s,i)=>pass?warpMask(s,fields[i]):s.mask),images=masks.map(m=>({sdf:distanceField(m,w,h)}))
    const pulls=use.map(()=>[]),least=h*.0008
    let sum=0,count=0
    for(let i=0;i<use.length;i++){
      const own=cams[i]
      for(const at of points(masks[i],w,pass,460)){
        const px=at%w+.5,py=(at/w|0)+.5,ray=rays(own,(px-w*.5)/h,(py-h*.5)/h)
        const depth=witness(ray,cams,images,i,w,h,least,110,store)
        count++
        if(depth===null){pulls[i].push([px/h,py/h,0,0,1]);continue}
        const X=[0,1,2].map(k=>ray[k]+ray[k+3]*depth),move=[0,0,0]
        let worst=0
        for(let j=0;j<use.length;j++){
          if(j===i)continue
          const c=cams[j],dot=(a,t)=>a[0]*X[0]+a[1]*X[1]+a[2]*X[2]+t,z=dot(c.Z,c.d)
          const u=dot(c.X,c.tx)/z*h*c.f+(w-1)/2,v=dot(c.Y,c.ty)/z*h*c.f+(h-1)/2,sdf=images[j].sdf
          const out=least-sample(sdf,u,v,w,h)
          if(out<=0){pulls[j].push([(u+.5)/h,(v+.5)/h,0,0,.25]);continue}
          const r=Math.max(1.5,out*.5)
          let gx=sample(sdf,u+r,v,w,h)-sample(sdf,u-r,v,w,h),gy=sample(sdf,u,v+r,w,h)-sample(sdf,u,v-r,w,h)
          const g=Math.hypot(gx,gy)
          if(!(g>1e-6))continue
          gx/=g;gy/=g;worst=Math.max(worst,out)
          // 어긋난 양을 두 사진이 반씩 나눠 옮긴다.
          pulls[j].push([(u+.5)/h,(v+.5)/h,-.5*gx*out/h,-.5*gy*out/h,1])
          for(let k=0;k<3;k++)move[k]+=.5*out*z/(h*c.f)*(gx*c.X[k]+gy*c.Y[k])
        }
        sum+=worst*worst
        const z=own.Z[0]*X[0]+own.Z[1]*X[1]+own.Z[2]*X[2]+own.d,a=own.X,b=own.Y
        pulls[i].push([px/h,py/h,own.f/z*(a[0]*move[0]+a[1]*move[1]+a[2]*move[2]),own.f/z*(b[0]*move[0]+b[1]*move[1]+b[2]*move[2]),1])
      }
    }
    history.push(Math.sqrt(sum/count)*1024/Math.max(w,h))
    fields.forEach((D,i)=>{
      const add=new Float32Array(D.length),weight=new Float32Array(NODES*NODES).fill(1),sx=w/h/(NODES-1),sy=1/(NODES-1),reach=REACH*(pass<rounds/2?1.5:1)
      for(const [x,y,dx,dy,m] of pulls[i])for(let q=Math.max(0,Math.ceil((y-2.5*reach)/sy));q<=Math.min(NODES-1,(y+2.5*reach)/sy);q++)for(let p=Math.max(0,Math.ceil((x-2.5*reach)/sx));p<=Math.min(NODES-1,(x+2.5*reach)/sx);p++){
        const k=m*Math.exp(-((p*sx-x)**2+(q*sy-y)**2)/(2*reach*reach)),n=q*NODES+p
        weight[n]+=k;add[2*n]+=k*dx;add[2*n+1]+=k*dy
      }
      for(let n=0;n<weight.length;n++){
        const x=D[2*n]+add[2*n]/weight[n],y=D[2*n+1]+add[2*n+1]/weight[n],k=Math.min(1,MOST/Math.max(1e-9,Math.hypot(x,y)))
        D[2*n]=x*k;D[2*n+1]=y*k
      }
    })
    progress?.((pass+1)/rounds)
  }
  const out=views.slice(),moved=views.map(()=>0)
  use.forEach((i,k)=>{
    const v=views[i],{width:W,height:H}=v,D=fields[k],mask=warpMask({mask:v.mask,w:W,h:H},D),rgba=new Uint8ClampedArray(v.rgba?4*W*H:0),d=[0,0]
    for(let n=0;n<D.length;n+=2)moved[i]=Math.max(moved[i],Math.hypot(D[n],D[n+1]))
    if(v.rgba)for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      shift(D,(x+.5)/W,(y+.5)/H,d)
      const a=Math.max(0,Math.min(W-1.001,x-d[0]*H)),b=Math.max(0,Math.min(H-1.001,y-d[1]*H)),p=a|0,q=b|0,f=a-p,g=b-q,s=4*(q*W+p),t=4*(y*W+x)
      for(let c=0;c<4;c++)rgba[t+c]=(v.rgba[s+c]*(1-f)+v.rgba[s+4+c]*f)*(1-g)+(v.rgba[s+4*W+c]*(1-f)+v.rgba[s+4*W+4+c]*f)*g
    }
    out[i]={...v,mask,...v.rgba&&{rgba}}
  })
  return {views:out,moved,rest:history.at(-1),history}
}
