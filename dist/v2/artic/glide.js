// 이웃한 두 사진 사이를 돌려 볼 때, 같은 무늬가 어디로 옮겨 가는지 미리 찾아 둔다.
// 모양의 깊이가 조금 틀리면 같은 부품이 사진마다 다른 자리에 투영된다. 사진을 한순간에 바꾸면 기체가 튀고
// 그냥 섞으면 둘로 보이므로, 두 사진의 한가운데에서 본 화면에 이동량을 적어 두고 서로를 향해 옮기며 섞는다.
const S=512,cell=4,half=2,levels=4,reach=2
export const grid=S/cell

const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const unit=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n)}
const turn=2*Math.PI,wrap=a=>(a%turn+turn)%turn

// 둘레 사진을 방위각 순서로 이은 쌍과 윗면 사진. used는 색에 쓰는 사진이다.
export function pairs(toward,used=toward.map(()=>true)){
  const all=toward.map((d,i)=>i).filter(i=>used[i])
  const around=all.filter(i=>toward[i][1]<.8),ring=around.length?around:all
  const list=ring.map(i=>({i,at:Math.atan2(toward[i][0],toward[i][2])})).sort((a,b)=>a.at-b.at)
  return {top:all.find(i=>!ring.includes(i))??-1,
    pairs:list.map(({i,at},k)=>{
      const next=list[(k+1)%list.length]
      return {a:i,b:next.i,start:at,span:list.length>1?wrap(next.at-at)||1e-3:turn}
    })}
}

function shrink({data,inside,width:w,height:h}){
  const W=w>>1,H=h>>1,out=new Uint8ClampedArray(4*W*H),kept=new Uint8Array(W*H)
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const a=4*(2*y*w+2*x),b=a+4*w,o=4*(y*W+x)
    kept[o/4]=inside[a/4]&inside[a/4+1]&inside[b/4]&inside[b/4+1]
    for(let k=0;k<3;k++)out[o+k]=(data[a+k]+data[a+4+k]+data[b+k]+data[b+4+k]+2)>>2
  }
  return {data:out,inside:kept,width:W,height:H}
}

// 두 사진의 한가운데에서 기체를 보는 화면. 행렬은 사진 모음의 행렬과 같은 꼴(u·w, v·w, –, w)이다.
function middle(points,center,da,db){
  const dir=unit(da.map((v,k)=>v+db[k])),right=unit(cross([0,1,0],dir)),up=cross(dir,right)
  let far=0
  for(let i=0;i<points.length;i+=3)far=Math.max(far,Math.hypot(points[i]-center[0],points[i+1]-center[1],points[i+2]-center[2]))
  const away=6*far,eye=center.map((v,k)=>v+away*dir[k])
  let wide=0
  for(let i=0;i<points.length;i+=3){
    const d=[points[i]-eye[0],points[i+1]-eye[1],points[i+2]-eye[2]],w=-dot(d,dir)
    wide=Math.max(wide,Math.abs(dot(d,right))/w,Math.abs(dot(d,up))/w)
  }
  const K=.48/wide,matrix=new Array(16).fill(0),e=[dot(eye,right),dot(eye,up),dot(eye,dir)]
  for(let k=0;k<3;k++){
    matrix[4*k]=K*right[k]-.5*dir[k]
    matrix[4*k+1]=-K*up[k]-.5*dir[k]
    matrix[4*k+3]=-dir[k]
  }
  matrix[12]=-K*e[0]+.5*e[2];matrix[13]=K*e[1]+.5*e[2];matrix[15]=e[2]
  return {eye,dir,right,up,K,matrix}
}

// 화면의 픽셀마다 가장 앞의 면과 거리를 구한다.
function raster({index,points},m){
  const zs=new Float32Array(S*S),id=new Int32Array(S*S).fill(-1),n=points.length/3,xy=new Float32Array(3*n)
  for(let i=0;i<n;i++){
    const x=points[3*i],y=points[3*i+1],z=points[3*i+2],w=m[3]*x+m[7]*y+m[11]*z+m[15]
    xy[3*i]=(m[0]*x+m[4]*y+m[8]*z+m[12])/w*S;xy[3*i+1]=(m[1]*x+m[5]*y+m[9]*z+m[13])/w*S;xy[3*i+2]=1/w
  }
  for(let f=0;f<index.length;f+=3){
    const [a,b,c]=[3*index[f],3*index[f+1],3*index[f+2]]
    const x0=xy[a],y0=xy[a+1],x1=xy[b],y1=xy[b+1],x2=xy[c],y2=xy[c+1],area=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
    if(Math.abs(area)<1e-9)continue
    const l=Math.max(0,Math.ceil(Math.min(x0,x1,x2)-.5)),r=Math.min(S-1,Math.floor(Math.max(x0,x1,x2)-.5))
    const t=Math.max(0,Math.ceil(Math.min(y0,y1,y2)-.5)),d=Math.min(S-1,Math.floor(Math.max(y0,y1,y2)-.5))
    for(let y=t;y<=d;y++)for(let x=l;x<=r;x++){
      const u=((x+.5-x0)*(y2-y0)-(x2-x0)*(y+.5-y0))/area,v=((x1-x0)*(y+.5-y0)-(x+.5-x0)*(y1-y0))/area
      if(u<0||v<0||u+v>1)continue
      const z=xy[a+2]*(1-u-v)+xy[b+2]*u+xy[c+2]*v,k=y*S+x
      if(z>zs[k]){zs[k]=z;id[k]=f/3}
    }
  }
  return {zs,id}
}

// 화면의 표본마다 두 사진에서의 자리, 화면에서 한 픽셀 옮길 때의 변화, 보이는지를 구한다.
const wide=S/half
function samples(cam,{zs,id},bits,ends,matrices,width,height){
  const at=new Float32Array(wide*wide*12),sees=new Uint8Array(wide*wide)
  const put=(o,m,x,y,z)=>{
    const w=m[3]*x+m[7]*y+m[11]*z+m[15]
    return [(m[0]*x+m[4]*y+m[8]*z+m[12])/w*width,(m[1]*x+m[5]*y+m[9]*z+m[13])/w*height]
  }
  for(let y=0;y<wide;y++)for(let x=0;x<wide;x++){
    const X=x*half+1,Y=y*half+1,k=Y*S+X,s=y*wide+x
    if(id[k]<0)continue
    const w=1/zs[k],u=((X+.5)/S-.5)/cam.K,v=(.5-(Y+.5)/S)/cam.K,step=w/cam.K/S
    const p=[0,1,2].map(q=>cam.eye[q]+w*(cam.right[q]*u+cam.up[q]*v-cam.dir[q]))
    sees[s]=4
    ends.forEach((l,e)=>{
      if(bits[id[k]]>>l&1)sees[s]|=1<<e
      const o=12*s+6*e,m=matrices[l],c=put(o,m,...p)
      const r=put(o,m,...p.map((q,j)=>q+step*cam.right[j])),d=put(o,m,...p.map((q,j)=>q-step*cam.up[j]))
      at.set([c[0],c[1],r[0]-c[0],r[1]-c[1],d[0]-c[0],d[1]-c[1]],o)
    })
  }
  return {at,sees}
}

// 칸마다 이동량을 찾는다. 가운데 화면의 한 점이 앞 사진에서는 -f/2, 뒤 사진에서는 +f/2 자리에 있다고 본다.
function search({at,sees},chain){
  const taken=new Float32Array(6*(2*reach+1)**2)
  let count=0,shift=[0,0,0]
  // 밝기 차이는 대부분 빼고 무늬만 비교한다. 표본이 모자라면 -1.
  function compare(cx,cy,fx,fy,l){
    const {data,inside,width,height}=chain[l],shrunk=2**-(l+1),step=2**l
    let n=0,r=0,g=0,b=0,lost=0
    count=0
    for(let j=-reach;j<=reach;j++)for(let i=-reach;i<=reach;i++){
      const x=cx+i*step,y=cy+j*step
      if(x<0||y<0||x>=wide||y>=wide)continue
      const s=y*wide+x
      if((sees[s]&3)!==3)continue
      const o=12*s,p=o+6
      const ax=(at[o]-(at[o+2]*fx+at[o+4]*fy)/2)*shrunk|0,ay=(at[o+1]-(at[o+3]*fx+at[o+5]*fy)/2)*shrunk|0
      const bx=(at[p]+(at[p+2]*fx+at[p+4]*fy)/2)*shrunk|0,by=(at[p+1]+(at[p+3]*fx+at[p+5]*fy)/2)*shrunk|0
      if(ax<0||ay<0||bx<0||by<0||ax>=width||bx>=width||ay>=height||by>=height||!inside[ay*width+ax]||!inside[by*width+bx]){lost++;continue}
      const q=4*(ay*width+ax),t=4*(by*width+bx)
      r+=taken[n]=data[t]-data[q];g+=taken[n+1]=data[t+1]-data[q+1];b+=taken[n+2]=data[t+2]-data[q+2]
      n+=3;count++
    }
    // 기체 밖을 읽게 되는 이동은 고르지 않는다.
    if(count<6)return lost>6?60:-1
    shift=[r/count,g/count,b/count]
    const [R,G,B]=shift.map(v=>.7*v)
    let sum=0
    for(let k=0;k<n;k+=3)sum+=Math.min(60,(Math.abs(taken[k]-R)+Math.abs(taken[k+1]-G)+Math.abs(taken[k+2]-B))/3)
    return (sum+60*lost)/(count+lost)
  }
  const tried=new Float32Array(64)
  let flow,size
  for(let l=levels-1;l>=0;l--){
    const n=grid>>l,next=new Float32Array(2*n*n),unit=2**l,live=[]
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const k=y*n+x
      if(flow){const j=(y>>1)*size+(x>>1);next[2*k]=flow[2*j];next[2*k+1]=flow[2*j+1]}
      const cx=(x+.5)*cell/half*unit|0,cy=(y+.5)*cell/half*unit|0
      let near=false
      for(let j=-reach;j<=reach&&!near;j++)for(let i=-reach;i<=reach;i++){
        const X=cx+i*unit,Y=cy+j*unit
        if(X>=0&&Y>=0&&X<wide&&Y<wide&&sees[Y*wide+X]){near=true;break}
      }
      if(near)live.push([k,x,y,cx,cy])
    }
    for(let pass=0;pass<(l?4:3);pass++){
      const far=l===levels-1&&pass<2?3:1,jump=pass<2?unit:unit/2
      for(const [k,x,y,cx,cy] of pass&1?live.slice().reverse():live){
        const around=[]
        if(x)around.push(2*k-2)
        if(x<n-1)around.push(2*k+2)
        if(y)around.push(2*(k-n))
        if(y<n-1)around.push(2*(k+n))
        let best=Infinity,bx=0,by=0,tries=0
        const attempt=(fx,fy)=>{
          // 이웃은 대개 같은 값을 가지므로 이미 본 후보는 다시 비교하지 않는다.
          for(let j=0;j<tries;j+=2)if(tried[j]===fx&&tried[j+1]===fy)return
          tried[tries++]=fx;tried[tries++]=fy
          // 어긋남은 주로 깊이에서 오므로 가로로 움직인다. 이웃과 비슷하게 움직이는 쪽을 고른다.
          let e=(.12*Math.abs(fx)+.3*Math.abs(fy))/unit
          for(const j of around)e+=.6*Math.min(6,Math.hypot(fx-next[j],fy-next[j+1])/unit)
          if(e>=best)return
          e+=Math.max(0,compare(cx,cy,fx,fy,l))
          if(e<best){best=e;bx=fx;by=fy}
        }
        const ox=next[2*k],oy=next[2*k+1]
        attempt(ox,oy)
        attempt(0,0)
        for(const j of around)attempt(next[j],next[j+1])
        for(let j=-1;j<=1;j++)for(let i=-far;i<=far;i++)if(i||j)attempt(ox+i*jump,oy+j*jump)
        next[2*k]=bx;next[2*k+1]=by
      }
    }
    flow=next;size=n
  }
  return {flow,check(x,y){
    const k=y*grid+x,cost=compare((x+.5)*cell/half|0,(y+.5)*cell/half|0,flow[2*k],flow[2*k+1],0)
    return {cost,shift}
  }}
}

const linear=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}

// 칸마다 [앞 사진의 이동 u v, 뒤 사진의 이동 u v] [믿을 만한 정도, 거리] [밝기 차 r g b]를 세 칸짜리 줄로 적는다.
export function glide(mesh,bits,sheet,{center,toward},used){
  const {top,pairs:list}=pairs(toward,used),chain=[shrink(sheet)]
  while(chain.length<levels)chain.push(shrink(chain.at(-1)))
  const width=3*grid,data=new Float32Array(4*width*grid*list.length)
  const out=list.map((pair,p)=>{
    const cam=middle(mesh.points,center,toward[pair.a],toward[pair.b])
    // 사진이 빠져 간격이 넓으면 맞는 무늬를 믿을 수 없다. 옮기지 않고 짧게 바꾼다.
    if(pair.a===pair.b||pair.span>1.75)return {...pair,matrix:cam.matrix}
    const seen=raster(mesh,cam.matrix),dots=samples(cam,seen,bits,[pair.a,pair.b],sheet.matrices,sheet.width,sheet.height)
    const {flow,check}=search(dots,chain),n=grid*grid,known=new Uint8Array(n),cells=new Float32Array(9*n)
    for(let y=0;y<grid;y++)for(let x=0;x<grid;x++){
      const k=y*grid+x
      let s=-1
      for(const [i,j] of [[1,1],[0,0],[1,0],[0,1]]){
        const q=(y*2+j)*wide+x*2+i
        if(dots.sees[q]){s=q;break}
      }
      if(s<0)continue
      known[k]=1
      const {cost,shift}=check(x,y),fx=flow[2*k]/2,fy=flow[2*k+1]/2,o=9*k,a=12*s,b=a+6,at=dots.at
      cells[o]=-(at[a+2]*fx+at[a+4]*fy)/sheet.width;cells[o+1]=-(at[a+3]*fx+at[a+5]*fy)/sheet.height
      cells[o+2]=(at[b+2]*fx+at[b+4]*fy)/sheet.width;cells[o+3]=(at[b+3]*fx+at[b+5]*fy)/sheet.height
      cells[o+4]=cost<0?0:Math.max(0,Math.min(1,(26-cost)/12))
      cells[o+5]=1/seen.zs[(s/wide|0)*half*S+S+s%wide*half+1]
      if(cost>=0)for(let q=0;q<3;q++)cells[o+6+q]=shift[q]*cells[o+4]
    }
    // 밝기 차이는 넓게 고르게 하고, 믿을 만한 정도는 이웃과 이어 준다.
    const soft=(from,r,weight)=>{
      const next=new Float32Array(n)
      for(let y=0;y<grid;y++)for(let x=0;x<grid;x++){
        const k=y*grid+x
        if(!known[k])continue
        let sum=0,all=0
        for(let j=Math.max(0,y-r);j<=Math.min(grid-1,y+r);j++)for(let i=Math.max(0,x-r);i<=Math.min(grid-1,x+r);i++){
          const q=j*grid+i
          if(known[q]){sum+=cells[9*q+from];all+=weight?cells[9*q+4]:1}
        }
        next[k]=all>1e-3?sum/all:0
      }
      return next
    }
    // 맞는 무늬가 확실하지 않은 곳은 옮기지 않는다.
    const sure=soft(4,2,false)
    for(let k=0;k<n;k++){
      const t=Math.max(0,Math.min(1,(sure[k]-.15)/.35)),keep=t*t*(3-2*t)
      for(let q=0;q<4;q++)cells[9*k+q]*=keep
    }
    const tone=[6,7,8].map(q=>soft(q,6,true)),trust=soft(4,1,false)
    for(let k=0;k<n;k++){
      cells[9*k+4]=trust[k]
      for(let q=0;q<3;q++){
        const v=Math.max(-70,Math.min(70,tone[q][k]))
        cells[9*k+6+q]=linear(128+v/2)-linear(128-v/2)
      }
    }
    // 윤곽 밖으로 몇 칸 넓혀, 가장자리에서 값이 0으로 끌려가지 않게 한다.
    for(let step=0;step<4;step++){
      const add=[]
      for(let k=0;k<n;k++)if(!known[k]){
        const x=k%grid
        const from=[x?k-1:-1,x<grid-1?k+1:-1,k-grid,k+grid].find(q=>q>=0&&q<n&&known[q])
        if(from!==undefined)add.push([k,from])
      }
      for(const [k,from] of add){known[k]=1;cells.copyWithin(9*k,9*from,9*from+9)}
    }
    for(let k=0;k<n;k++){
      const row=4*((p*grid+(k/grid|0))*width+k%grid),c=9*k
      data.set(cells.subarray(c,c+4),row)
      data.set([cells[c+4],cells[c+5],0,0],row+4*grid)
      data.set([cells[c+6],cells[c+7],cells[c+8],0],row+8*grid)
    }
    return {...pair,matrix:cam.matrix}
  })
  return {top,pairs:out,data,width,height:grid*list.length}
}
