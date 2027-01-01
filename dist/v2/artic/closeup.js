// 얼굴 근접 사진을 정면 사진의 얼굴 자리에 맞춘다. 가까이서 찍으면 원근이 달라지므로
// 크기와 기울기를 먼저 넓게 찾고, 원근까지 맞춘 뒤, 남은 어긋남은 칸마다 조금씩 옮긴다.
// 화소 배열만 다루므로 Node에서 그대로 시험한다.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))

// 면적 평균으로 줄인다. kept는 기체가 있는 화소의 비율이다.
export function resize({data,width,height,kept,head,face=[.5,.5,.5]},w,h){
  const out=new Float32Array(3*w*h),part=new Float32Array(w*h),focus=new Float32Array(w*h)
  const sx=width/w,sy=height/h,nx=Math.max(1,Math.ceil(sx)),ny=Math.max(1,Math.ceil(sy))
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let r=0,g=0,b=0,k=0,f=0
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const q=Math.min(height-1,(y+(j+.5)/ny)*sy|0)*width+Math.min(width-1,(x+(i+.5)/nx)*sx|0)
      r+=data[4*q];g+=data[4*q+1];b+=data[4*q+2];k+=kept?kept[q]:1;f+=head?head[q]:1
    }
    const n=nx*ny,o=y*w+x
    out[3*o]=r/n;out[3*o+1]=g/n;out[3*o+2]=b/n;part[o]=k/n
    // face는 얼굴의 가운데와 크기(칸의 너비가 1)다. 가까이서 찍으면 날개와 어깨는 얼굴보다 훨씬 커지고 어긋나므로 거의 보지 않는다.
    const X=(x+.5)/w-face[0],Y=((y+.5)/h-face[1])*height/width
    focus[o]=(.05+.95*f/n)*Math.exp(-(X*X+Y*Y)/face[2]**2)
  }
  return {rgb:out,part,focus,width:w,height:h}
}
function take({rgb,width,height},x,y,out){
  const u=x-.5,v=y-.5
  if(u<0||v<0||u>width-1||v>height-1)return false
  const i=Math.min(width-2,u|0),j=Math.min(height-2,v|0),s=u-i,t=v-j,a=3*(j*width+i),d=3*width
  for(let c=0;c<3;c++)out[c]=(rgb[a+c]*(1-s)+rgb[a+3+c]*s)*(1-t)+(rgb[a+d+c]*(1-s)+rgb[a+d+3+c]*s)*t
  return true
}
// 행렬은 0~1로 나타낸 정면 얼굴 칸의 좌표를 근접 사진의 좌표(가로를 1로)로 보낸다.
export const send=(m,x,y)=>{const w=m[6]*x+m[7]*y+1;return [(m[0]*x+m[1]*y+m[2])/w,(m[3]*x+m[4]*y+m[5])/w]}

// 밝기와 색조가 달라도 비교할 수 있게 채널마다 평균을 빼고 함께 정규화한다.
function agree(ref,shot,m,least){
  const s=[0,0,0,0,0,0],p=[0,0,0]
  let rr=0,cc=0,rc=0,n=0,all=0
  for(let y=0,o=0;y<ref.height;y++)for(let x=0;x<ref.width;x++,o++)if(ref.part[o]>.6){
    const g=ref.focus[o]
    all+=g
    const [u,v]=send(m,(x+.5)/ref.width,(y+.5)/ref.height)
    if(!take(shot,u*shot.width,v*shot.width,p))continue
    n+=g
    for(let c=0;c<3;c++){const a=ref.rgb[3*o+c],b=p[c];s[c]+=g*a;s[3+c]+=g*b;rr+=g*a*a;cc+=g*b*b;rc+=g*a*b}
  }
  if(!all||n<least*all)return -1
  for(let c=0;c<3;c++){rr-=s[c]**2/n;cc-=s[3+c]**2/n;rc-=s[c]*s[3+c]/n}
  return rc/Math.sqrt(Math.max(1,rr)*Math.max(1,cc))
}

function coarse(front,close,tall){
  // 머리가 칸보다 작게 차지하므로 얼굴 칸 전체가 근접 사진보다 클 수도 있다.
  const aspect=front.height/front.width,size=Math.round(20/Math.sqrt(aspect)),ref=resize(front,size,Math.round(size*aspect)),found=[]
  for(let f=.35;f<2.3;f*=1.13){
    const w=Math.round(size/f)
    if(w<9||w>90)continue
    const shot=resize(close,w,Math.max(8,Math.round(w*tall))),step=1/w
    for(const turn of [0,-.13,.13,-.26,.26]){
      const c=f*Math.cos(turn),d=f*Math.sin(turn)
      for(let y=.15*tall;y<.85*tall;y+=step)for(let x=.15;x<.85;x+=step){
        const m=[c,-d*aspect,x-.5*c+.5*d*aspect,d,c*aspect,y-.5*d-.5*c*aspect,0,0],score=agree(ref,shot,m,.55)
        if(score>.3)found.push({m,score})
      }
    }
  }
  found.sort((a,b)=>b.score-a.score)
  const best=[]
  for(const f of found){
    if(best.every(b=>Math.hypot(b.m[2]-f.m[2],b.m[5]-f.m[5])>.06||Math.abs(b.m[0]/f.m[0]-1)>.12))best.push(f)
    if(best.length>47)break
  }
  return best
}

function solve(A,b){
  const n=b.length
  for(let i=0;i<n;i++){
    let p=i
    for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r
    if(Math.abs(A[p][i])<1e-9)return null;
    [A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]]
    for(let r=i+1;r<n;r++){
      const k=A[r][i]/A[i][i]
      if(k){for(let c=i;c<n;c++)A[r][c]-=k*A[i][c];b[r]-=k*b[i]}
    }
  }
  for(let i=n-1;i>=0;i--){for(let c=i+1;c<n;c++)b[i]-=A[i][c]*b[c];b[i]/=A[i][i]}
  return b
}

// 겹친 화소를 모아 채널마다 밝기 배율과 높이를 맞추고 일치를 잰다. 날개, 어깨, 배경처럼 크게 다른 일부가
// 점수를 좌우하지 않도록 차이의 영향에 한계를 둔다. 1이면 같고, 무늬가 상관없으면 0에 가깝다.
const limit=60**2
function compare(ref,shot,m,go=send){
  const list=[],p=[0,0,0],W=shot.width
  let all=0,n=0
  for(let y=0,o=0;y<ref.height;y++)for(let x=0;x<ref.width;x++,o++)if(ref.part[o]>.6&&ref.focus[o]>.01){
    const X=(x+.5)/ref.width,Y=(y+.5)/ref.height,[u,v]=go(m,X,Y)
    all+=ref.focus[o]
    if(!take(shot,u*W,v*W,p))continue
    n+=ref.focus[o]
    list.push(o,X,Y,u,v,p[0],p[1],p[2])
  }
  if(list.length<400||n<.6*all)return {score:-1}
  const tone=[]
  let miss=0,spread=0
  for(let c=0;c<3;c++){
    let k=1,h=0,mean=0
    for(let round=0;round<5;round++){
      let s=0,sb=0,sa=0,bb=0,ab=0
      for(let i=0;i<list.length;i+=8){
        const a=ref.rgb[3*list[i]+c],b=list[i+5+c],g=ref.focus[list[i]]*(round?1/(1+((a-k*b-h)/30)**2):1)
        s+=g;sb+=g*b;sa+=g*a;bb+=g*b*b;ab+=g*a*b
      }
      if(!round)mean=sa/s
      k=clamp((ab-sa*sb/s)/Math.max(1,bb-sb*sb/s),.4,2.5);h=(sa-k*sb)/s
    }
    tone.push([k,h])
    for(let i=0;i<list.length;i+=8){
      const a=ref.rgb[3*list[i]+c],g=ref.focus[list[i]]
      miss+=g*Math.min(limit,(a-k*list[i+5+c]-h)**2);spread+=g*Math.min(limit,(a-mean)**2)
    }
  }
  return {score:1-miss/Math.max(1,spread),tone,list}
}

// 색 차이를 줄이는 방향으로 행렬을 조금씩 고친다. 크게 다른 화소의 영향은 줄인다.
function refine(ref,shot,m,count,rounds){
  const px=[0,0,0],py=[0,0,0],W=shot.width,tilt=ref.height/ref.width
  let now=compare(ref,shot,m)
  for(let round=0;round<rounds&&now.list;round++){
    const {list,tone}=now
    const A=Array.from({length:count},()=>new Float64Array(count)),B=new Float64Array(count),J=new Float64Array(8)
    for(let i=0;i<list.length;i+=8){
      const o=list[i],X=list[i+1],Y=list[i+2],u=list[i+3],v=list[i+4],d=m[6]*X+m[7]*Y+1
      if(!take(shot,u*W+1,v*W,px)||!take(shot,u*W,v*W+1,py))continue
      for(let c=0;c<3;c++){
        const [k,h]=tone[c],b=list[i+5+c],gx=k*(px[c]-b)*W/d,gy=k*(py[c]-b)*W/d,e=ref.rgb[3*o+c]-k*b-h,w=ref.focus[o]/(1+(e/30)**2)
        J[0]=gx*X;J[1]=gx*Y;J[2]=gx;J[3]=gy*X;J[4]=gy*Y;J[5]=gy;J[6]=-(gx*u+gy*v)*X;J[7]=-(gx*u+gy*v)*Y
        // 네 값이면 크기, 기울기, 위치만 고쳐 얼굴이 찌그러지지 않는다.
        if(count===4){J[0]+=tilt*J[4];J[1]=J[3]-tilt*J[1];J[3]=J[5]}
        for(let a=0;a<count;a++){B[a]+=w*J[a]*e;for(let b=a;b<count;b++)A[a][b]+=w*J[a]*J[b]}
      }
    }
    for(let a=0;a<count;a++){A[a][a]*=1.01;for(let b=0;b<a;b++)A[a][b]=A[b][a]}
    const step=solve(A.map(r=>Array.from(r)),Array.from(B))
    if(!step)break
    const all=count===4?[step[0],-tilt*step[1],step[2],step[1],tilt*step[0],step[3]]:step
    let next,test
    // 너무 멀리 갔으면 반만 간다.
    for(const part of [1,.5,.25]){
      next=m.map((v,i)=>v+part*(all[i]??0));test=compare(ref,shot,next)
      if(test.score>now.score)break
    }
    if(!(test.score>now.score))break
    const gain=test.score-now.score
    m=next;now=test
    if(gain<1e-4)break
  }
  return {m,score:now.score}
}

const cells=20
// 얼굴 칸을 바둑판으로 나눠 남은 어긋남을 찾는다. [옮길 양 x y, 믿을 만한 정도]
function settle(ref,shot,m){
  const n=cells,half=Math.round(ref.width/n*1.1),W=shot.width,flow=new Float32Array(3*n*n),seen=new Uint8Array(n*n),p=[0,0,0]
  const reach=.035,pixel=1/ref.width
  function local(cx,cy,fx,fy){
    const s=[0,0,0,0,0,0]
    let rr=0,cc=0,rc=0,k=0
    for(let j=-half;j<=half;j+=2)for(let i=-half;i<=half;i+=2){
      const x=cx+i,y=cy+j,o=y*ref.width+x
      if(x<0||y<0||x>=ref.width||y>=ref.height||ref.part[o]<.6)continue
      const [u,v]=send(m,(x+.5)/ref.width,(y+.5)/ref.height)
      if(!take(shot,(u+fx)*W,(v+fy)*W,p))continue
      k++
      for(let c=0;c<3;c++){const a=ref.rgb[3*o+c],b=p[c];s[c]+=a;s[3+c]+=b;rr+=a*a;cc+=b*b;rc+=a*b}
    }
    if(k<12)return null
    for(let c=0;c<3;c++){rr-=s[c]**2/k;cc-=s[3+c]**2/k;rc-=s[c]*s[3+c]/k}
    // 무늬가 없는 곳은 어디로 옮겨도 같다. 분모에 더한 값이 그런 곳의 점수를 낮춘다.
    return {score:(rc+40*k)/Math.sqrt((rr+40*k)*(cc+40*k)),busy:rr/k}
  }
  const size=Math.hypot(m[0],m[3]),one=pixel*size
  for(let gy=0;gy<n;gy++)for(let gx=0;gx<n;gx++){
    const cx=(gx+.5)*ref.width/n|0,cy=(gy+.5)*ref.height/n|0,g=gy*n+gx,zero=local(cx,cy,0,0)
    if(!zero)continue
    seen[g]=1
    let best=zero.score,bx=0,by=0
    const limit=Math.ceil(reach/pixel)
    for(let step=4;step>=1;step/=2){
      const ox=bx,oy=by,r=step===4?Math.ceil(limit/4):1
      for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
        const x=ox+i*step,y=oy+j*step
        if(Math.hypot(x,y)>limit)continue
        const t=local(cx,cy,x*one,y*one)
        if(t&&t.score-.008*Math.hypot(x,y)*200/ref.width>best+1e-4){best=t.score-.008*Math.hypot(x,y)*200/ref.width;bx=x;by=y}
      }
    }
    flow[3*g]=bx*one;flow[3*g+1]=by*one;flow[3*g+2]=clamp((best-.45)/.3,0,1)*clamp(zero.busy/60,.15,1)
  }
  // 이웃 여러 칸의 가운데 값을 쓰면 한 칸만 잘못 찾은 이동이 사라진다.
  const out=new Float32Array(3*n*n)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let sx=0,sy=0,sw=0
    const near=[]
    for(let j=Math.max(0,y-2);j<=Math.min(n-1,y+2);j++)for(let i=Math.max(0,x-2);i<=Math.min(n-1,x+2);i++){
      const g=j*n+i
      if(seen[g])near.push([flow[3*g],flow[3*g+1],(flow[3*g+2]+.02)*Math.exp(-((i-x)**2+(j-y)**2)/3)])
    }
    if(!near.length)continue
    const middle=k=>{const a=near.slice().sort((p,q)=>p[k]-q[k]),all=a.reduce((s,v)=>s+v[2],0);let s=0;for(const v of a){s+=v[2];if(s>=all/2)return v[k]}}
    const mx=middle(0),my=middle(1)
    for(const [fx,fy,w] of near){const q=w/(1+(Math.hypot(fx-mx,fy-my)/(2*one))**2);sx+=q*fx;sy+=q*fy;sw+=q}
    const g=y*n+x
    out[3*g]=sx/sw;out[3*g+1]=sy/sw
    // 옮긴 뒤에도 무늬가 다르면 이 칸에서는 근접 사진을 쓰지 않는다.
    const t=local((x+.5)*ref.width/n|0,(y+.5)*ref.height/n|0,out[3*g],out[3*g+1])
    out[3*g+2]=t?clamp((t.score-.2)/.25,0,1):0
  }
  // 이웃한 칸이 서로 다르게 움직이면 곧은 날개가 구불거린다. 거리가 다른 부품이 겹친 곳이므로 쓰지 않는다.
  const bend=new Float32Array(n*n)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(const [i,j] of [[1,0],[0,1]]){
    if(x+i>=n||y+j>=n)continue
    const a=y*n+x,b=(y+j)*n+x+i
    if(!seen[a]||!seen[b])continue
    const d=Math.hypot(out[3*a]-out[3*b],out[3*a+1]-out[3*b+1])/one
    bend[a]=Math.max(bend[a],d);bend[b]=Math.max(bend[b],d)
  }
  for(let g=0;g<n*n;g++)out[3*g+2]*=clamp((3-bend[g])/1.5,0,1)
  return out
}

export const least=.54
// front와 close는 {data:RGBA,width,height}, front.kept는 기체 영역이다. 맞지 않으면 null.
export function align(front,close){
  const tall=close.height/close.width,aspect=front.height/front.width
  let list=coarse(front,close,tall)
  if(!list.length)return {score:0}
  for(const [size,count,rounds,keep] of [[32,4,10,8],[56,4,12,4],[96,6,12,2],[176,8,12,1]]){
    const ref=resize(front,size,Math.round(size*aspect))
    list=list.map(({m})=>{
      const w=clamp(Math.round(size/Math.hypot(m[0],m[3])),16,900),shot=resize(close,w,Math.max(8,Math.round(w*tall)))
      return refine(ref,shot,m,count,rounds)
    }).sort((a,b)=>b.score-a.score).slice(0,keep)
  }
  const {m}=list[0]
  const size=200,ref=resize(front,size,Math.round(size*aspect)),w=clamp(Math.round(size/Math.hypot(m[0],m[3])),16,1200)
  const shot=resize(close,w,Math.max(8,Math.round(w*tall))),flow=settle(ref,shot,m),found={m,flow,cells}
  // 얼굴의 튀어나온 부분은 평평하게 펴서는 맞지 않으므로 칸마다 옮긴 뒤의 일치로 판단한다.
  const final=compare(ref,shot,found,at).score
  return final<least?{score:final}:{score:final,...found}
}
// 정면 얼굴 칸의 자리(0~1)에서 근접 사진의 자리와 믿을 만한 정도.
export function at({m,flow,cells:n},x,y){
  const u=clamp(x*n-.5,0,n-1.001),v=clamp(y*n-.5,0,n-1.001),i=u|0,j=v|0,s=u-i,t=v-j,a=3*(j*n+i),d=3*n
  const mix=c=>(flow[a+c]*(1-s)+flow[a+3+c]*s)*(1-t)+(flow[a+d+c]*(1-s)+flow[a+d+3+c]*s)*t
  const [X,Y]=send(m,x,y)
  return [X+mix(0),Y+mix(1),mix(2)]
}
