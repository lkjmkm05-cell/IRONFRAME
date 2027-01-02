// 표면마다 가장 잘 보이는 사진 한 장을 골라 원본 해상도로 입힌다.
// 여러 장을 섞으면 작은 정렬 오차가 겹친 상으로 보이므로, 사진이 바뀌는 경계의 삼각형에서만 섞는다.
import {seamlessLabels} from './labels.js'
import {levels} from './level.js'
import {sight,sheet,facing} from './angles.js'
import {glide} from './glide.js'
import {cleanse} from './spill.js'

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const neutral=[103,106,111]

export function weld(p){
  const lookup=new Map(),index=new Uint32Array(p.length/3),points=[]
  for(let j=0;j<p.length;j+=3){
    const key=p[j]+','+p[j+1]+','+p[j+2]
    let id=lookup.get(key)
    if(id===undefined){lookup.set(key,id=points.length/3);points.push(p[j],p[j+1],p[j+2])}
    index[j/3]=id
  }
  const count=points.length/3,faces=index.length/3,normal=new Float32Array(count*3),flat=new Float32Array(faces*3)
  const near=new Int32Array(faces*3).fill(-1),edges=new Map()
  for(let f=0;f<faces;f++){
    const [a,b,c]=[0,1,2].map(k=>3*index[3*f+k]),d=[0,1,2].map(k=>points[b+k]-points[a+k]),e=[0,1,2].map(k=>points[c+k]-points[a+k])
    const n=[d[1]*e[2]-d[2]*e[1],d[2]*e[0]-d[0]*e[2],d[0]*e[1]-d[1]*e[0]]
    for(let k=0;k<3;k++){flat[3*f+k]=n[k];for(const v of [a,b,c])normal[v+k]+=n[k]}
    for(let k=0;k<3;k++){
      const u=index[3*f+k],v=index[3*f+(k+1)%3],key=Math.min(u,v)*count+Math.max(u,v),other=edges.get(key)
      if(other===undefined)edges.set(key,3*f+k)
      else if(near[other]<0){near[other]=3*f+k;near[3*f+k]=other}
    }
  }
  const unit=a=>{for(let i=0;i<a.length;i+=3){const s=Math.hypot(a[i],a[i+1],a[i+2])||1;for(let k=0;k<3;k++)a[i+k]/=s}}
  unit(normal);unit(flat)
  return {points:Float32Array.from(points),index,normal,flat,near}
}

// 전경 경계까지의 거리. 경계 가까이에는 배경색이 번져 있다.
function inside(mask,w,h){
  const d=new Float32Array(w*h)
  for(let i=0;i<d.length;i++)d[i]=mask[i]?32:0
  const relax=(i,j,s)=>{if(d[j]+s<d[i])d[i]=d[j]+s}
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++)if(d[i]){
    if(x)relax(i,i-1,1)
    if(y){relax(i,i-w,1);if(x)relax(i,i-w-1,1.4);if(x<w-1)relax(i,i-w+1,1.4)}
  }
  for(let y=h-1,i=w*h-1;y>=0;y--)for(let x=w-1;x>=0;x--,i--)if(d[i]){
    if(x<w-1)relax(i,i+1,1)
    if(y<h-1){relax(i,i+w,1);if(x<w-1)relax(i,i+w+1,1.4);if(x)relax(i,i+w-1,1.4)}
  }
  return d
}

// 주변 몇 픽셀 안에서 가장 앞에 있는 표면. 앞쪽 부품의 가장자리에서는 그 부품의 색이 묻는다.
function closest(depth,w,h,r=5){
  const pass=(src,step,edge)=>{
    const out=src.slice()
    for(let i=0;i<out.length;i++){
      const [below,above]=edge(i)
      let best=out[i]
      for(let d=1;d<=r;d++){
        if(d<=below&&src[i-d*step]>best)best=src[i-d*step]
        if(d<=above&&src[i+d*step]>best)best=src[i+d*step]
      }
      out[i]=best
    }
    return out
  }
  const span=[0,0]
  const row=i=>{span[0]=i%w;span[1]=w-1-span[0];return span},column=i=>{span[0]=i/w|0;span[1]=h-1-span[0];return span}
  return pass(pass(depth,1,row),w,column)
}

function project(points,m,w,h,flip){
  const out=new Float32Array(points.length)
  for(let i=0;i<points.length;i+=3){
    const x=flip===undefined?points[i]:2*flip-points[i],y=points[i+1],z=points[i+2],d=m[3]*x+m[7]*y+m[11]*z+m[15]
    out[i]=.5*w*(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/d)
    out[i+1]=.5*h*(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)
    out[i+2]=1/d
  }
  return out
}

// 삼각형 안의 픽셀마다 무게중심 좌표를 넘긴다. grow만큼 바깥쪽도 포함한다.
function raster(ax,ay,bx,by,cx,cy,w,h,grow,visit){
  const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay,det=ux*vy-uy*vx
  if(Math.abs(det)<1e-9)return
  const long=Math.max(Math.hypot(ux,uy),Math.hypot(vx,vy),Math.hypot(ux-vx,uy-vy)),out=-grow*long/Math.abs(det)
  const x1=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx)+grow)),y1=Math.min(h-1,Math.ceil(Math.max(ay,by,cy)+grow))
  for(let y=Math.max(0,Math.floor(Math.min(ay,by,cy)-grow));y<=y1;y++)for(let x=Math.max(0,Math.floor(Math.min(ax,bx,cx)-grow));x<=x1;x++){
    const px=x+.5-ax,py=y+.5-ay,r=(px*vy-py*vx)/det,s=(ux*py-uy*px)/det
    if(r>=out&&s>=out&&r+s<=1-out)visit(y*w+x,1-r-s,r,s)
  }
}

function camera(mesh,view){
  const {width:w,height:h}=view,xy=project(mesh.points,view.matrix,w,h),depth=new Float32Array(w*h),{index}=mesh
  for(let i=0;i<index.length;i+=3){
    const a=3*index[i],b=3*index[i+1],c=3*index[i+2]
    raster(xy[a],xy[a+1],xy[b],xy[b+1],xy[c],xy[c+1],w,h,0,(k,u,v,s)=>{
      const d=u*xy[a+2]+v*xy[b+2]+s*xy[c+2]
      if(d>depth[k])depth[k]=d
    })
  }
  return {...view,xy,depth,front:closest(depth,w,h),first:view.front,room:inside(view.mask,w,h),confidence:view.confidence??1}
}

// 원본 해상도의 사진에서 색을 읽는다. 좌표는 정렬에 쓴 작은 사진 기준이다.
function read({photo:{data,width,height,x:ox,y:oy,scale}},x,y,out){
  const u=clamp(x*scale-ox-.5,0,width-1.001),v=clamp(y*scale-oy-.5,0,height-1.001),i=u|0,j=v|0,s=u-i,t=v-j,k=4*(j*width+i),d=4*width
  for(let c=0;c<3;c++)out[c]=(data[k+c]*(1-s)+data[k+4+c]*s)*(1-t)+(data[k+d+c]*(1-s)+data[k+d+4+c]*s)*t
}
const room=(c,x,y)=>x<0||y<0||x>=c.width||y>=c.height?0:c.room[(y|0)*c.width+(x|0)]

// 면마다 사진을 쓸 때의 비용. 가려졌거나 경계 밖이면 무한대다.
function costs(mesh,cams,flip,head,own){
  const {index,normal,flat,points}=mesh,faces=index.length/3,K=cams.length,cost=new Float32Array(faces*K).fill(Infinity)
  const mirror=flip===undefined?1:-1
  cams.forEach((c,l)=>{
    if(!c.confidence)return
    const xy=flip===undefined?c.xy:project(points,c.matrix,c.width,c.height,flip)
    c[flip===undefined?'xy':'mirrored']=xy
    for(let f=0;f<faces;f++){
      const v=[3*index[3*f],3*index[3*f+1],3*index[3*f+2]]
      const mean=k=>(points[v[0]+k]+points[v[1]+k]+points[v[2]+k])/3
      const dx=c.eye[0]-(flip===undefined?mean(0):2*flip-mean(0)),dy=c.eye[1]-mean(1),dz=c.eye[2]-mean(2)
      const n=[0,1,2].map(k=>flat[3*f+k]+normal[v[0]+k]/3+normal[v[1]+k]/3+normal[v[2]+k]/3)
      // 위에서 찍은 사진에서는 머리가 작아, 조금만 어긋나도 등짐과 날개의 색이 정수리에 묻는다.
      if(head?.[f]&&dy>.8*Math.hypot(dx,dy,dz))continue
      const length=Math.hypot(...n)*Math.hypot(dx,dy,dz)||1
      const facing=(mirror*n[0]*dx+n[1]*dy+n[2]*dz)/length
      if(facing<.08)continue
      // 더 찍은 뒤쪽 사진은 머리와 등에 먼저 쓴다. 팔다리와 날개는 그사이 조금 움직였을 수 있다.
      const lent=c.extra&&!own?.[f]?.35:0
      let clear=32,hidden=false,crossed=false
      for(const [a,b,g] of [[1/3,1/3,1/3],[.8,.1,.1],[.1,.8,.1],[.1,.1,.8]]){
        const x=a*xy[v[0]]+b*xy[v[1]]+g*xy[v[2]],y=a*xy[v[0]+1]+b*xy[v[1]+1]+g*xy[v[2]+1],d=a*xy[v[0]+2]+b*xy[v[1]+2]+g*xy[v[2]+2]
        const r=room(c,x,y),front=r?c.depth[(y|0)*c.width+(x|0)]:0,gap=front/d-1
        // 대칭으로 옮긴 점은 반대쪽 표면과 거의 같은 깊이에 있을 때만 쓴다.
        if(!r||gap>.006||mirror<0&&gap<-.01){hidden=true;break}
        clear=Math.min(clear,r)
        // 앞쪽 부품의 가장자리 바로 옆은 다른 사진이 없을 때만 쓴다.
        if(c.front[(y|0)*c.width+(x|0)]/d-1>.02)crossed=true
      }
      if(hidden)continue
      // 정면 사진에 보이는 얼굴과 가슴은 튀어나온 장식이 많다. 여기서 사진을 바꾸면 장식이 끊긴다.
      if(c.first&&facing>.25)crossed=false
      cost[f*K+l]=1-facing+.5*Math.max(0,1-clear/4)+.3*(1-c.confidence)-(c.first?.18:0)+(crossed?.7:0)+lent
    }
  })
  return cost
}

// 두 사진에 함께 보이는 표면에서 사진별 밝기와 색조 차이를 맞춘다.
function balance(mesh,cams,cost){
  const K=cams.length,offsets=cams.map(()=>[[],[],[]]),rgb=[0,0,0]
  for(let f=0;f<mesh.index.length/3;f++){
    const list=[]
    for(let l=0;l<K;l++)if(cost[f*K+l]<.55){
      const at=k=>(cams[l].xy[3*mesh.index[3*f]+k]+cams[l].xy[3*mesh.index[3*f+1]+k]+cams[l].xy[3*mesh.index[3*f+2]+k])/3
      read(cams[l],at(0),at(1),rgb)
      if(Math.min(...rgb)>24&&Math.max(...rgb)<244)list.push([l,rgb.map(Math.log)])
    }
    if(list.length<2)continue
    for(let k=0;k<3;k++){
      const mean=list.reduce((s,[,c])=>s+c[k],0)/list.length
      for(const [l,c] of list)offsets[l][k].push(mean-c[k])
    }
  }
  cams.forEach((c,l)=>{
    c.gain=offsets[l].map(list=>list.length<20?1:clamp(Math.exp(list.sort((a,b)=>a-b)[list.length>>1]),.78,1.35))
  })
}

// 다른 사진들이 서로 일치하는데 한 장만 색이 다르면 가린 부품이나 반사가 찍힌 것이다.
function outliers(mesh,cams,cost){
  const K=cams.length,{index}=mesh,rgb=[0,0,0],add=[]
  for(let f=0;f<index.length/3;f++){
    const list=[]
    for(let l=0;l<K;l++)if(cost[f*K+l]<Infinity){
      const xy=cams[l].xy,at=k=>(xy[3*index[3*f]+k]+xy[3*index[3*f+1]+k]+xy[3*index[3*f+2]+k])/3
      read(cams[l],at(0),at(1),rgb)
      list.push([l,...rgb.map((v,k)=>v*cams[l].gain[k])])
    }
    if(list.length<3)continue
    const apart=(a,b)=>(Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])+Math.abs(a[3]-b[3]))/3
    for(const a of list){
      const rest=list.filter(b=>b!==a),agreed=rest.every(b=>apart(b,rest[0])<35)
      if(!cams[a[0]].first&&agreed&&rest.every(b=>apart(a,b)>50))add.push(f*K+a[0])
    }
  }
  for(const i of add)cost[i]+=.6
}

// 좌우 대칭면의 x 위치. 정면에서 본 점유 칸이 가장 잘 겹치는 곳이다.
export function centerPlane(points){
  let low=Infinity,high=-Infinity,x0=Infinity,x1=-Infinity
  for(let i=0;i<points.length;i+=3){
    x0=Math.min(x0,points[i]);x1=Math.max(x1,points[i]);low=Math.min(low,points[i+1]);high=Math.max(high,points[i+1])
  }
  const cell=(high-low)/90||1,cells=new Map()
  for(let i=0;i<points.length;i+=3)cells.set(Math.round(points[i]/cell)*4096+Math.round((points[i+1]-low)/cell),[points[i],Math.round((points[i+1]-low)/cell)])
  let best=0,plane=(x0+x1)/2
  const mid=(x0+x1)/2,reach=.15*(x1-x0)
  for(let c=mid-reach;c<=mid+reach;c+=cell/2){
    let n=0
    for(const [x,row] of cells.values())if(cells.has(Math.round((2*c-x)/cell)*4096+row))n++
    if(n>best){best=n;plane=c}
  }
  return plane
}

// 같은 사진을 쓰는 이웃한 면을 한 조각으로 묶는다.
function pieces(mesh,label,sheets){
  const seen=new Uint8Array(label.length),list=[]
  for(let start=0;start<label.length;start++){
    if(seen[start]||label[start]<0)continue
    const faces=[start],l=label[start],xy=sheets[l].xy
    seen[start]=1
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
    for(let q=0;q<faces.length;q++)for(let k=0;k<3;k++){
      const v=3*mesh.index[3*faces[q]+k],e=mesh.near[3*faces[q]+k],g=e<0?-1:e/3|0
      x0=Math.min(x0,xy[v]);x1=Math.max(x1,xy[v]);y0=Math.min(y0,xy[v+1]);y1=Math.max(y1,xy[v+1])
      if(g>=0&&!seen[g]&&label[g]===l){seen[g]=1;faces.push(g)}
    }
    list.push({l,faces,x0,y0,x1,y1})
  }
  return list
}
const pad=4,cellSize=5
function place(list,plain,scale,limit){
  const boxes=list.map(p=>({p,w:Math.ceil((p.x1-p.x0)*scale)+2*pad+1,h:Math.ceil((p.y1-p.y0)*scale)+2*pad+1})).sort((a,b)=>b.h-a.h)
  let x=0,y=0,row=0
  for(const b of boxes){
    if(b.w>limit)return null
    if(x+b.w>limit){x=0;y+=row;row=0}
    b.x=x;b.y=y;x+=b.w;row=Math.max(row,b.h)
    if(y+row>limit)return null
  }
  const base=y+row,rows=Math.ceil(plain/Math.floor(limit/cellSize)),height=base+rows*cellSize
  return height>limit?null:{boxes,base,height:Math.max(cellSize,height)}
}

// extra인 사진은 색만 보태고, 보는 방향에 따라 바꾸는 사진에는 넣지 않는다. own은 그 사진을 먼저 쓸 면이다.
export function bake(packed,views,{limit=4096,angles=false,head,own}={}){
  const count=packed.length/24
  if(!count||!Number.isInteger(count)||!views.length||!(limit>=64))throw Error('사진 배열과 메시 형식을 확인하세요.')
  for(const {photo,mask,width,height} of views)
    if(mask?.length!==width*height||photo?.data.length!==4*photo.width*photo.height)throw Error('사진과 전경의 크기를 확인하세요.')
  const mesh=weld(packed.subarray(0,count*9)),{index,near,points}=mesh
  const clean=cleanse(views,views.map(v=>inside(v.mask,v.width,v.height)))
  const cams=views.map((v,i)=>camera(mesh,{...v,...clean[i]})),K=cams.length,sheets=[...cams]
  const cost=costs(mesh,cams,undefined,head,own)
  balance(mesh,cams,cost)
  const color=(c,xy,v,out)=>{
    read(c,xy[3*v],xy[3*v+1],out)
    for(let k=0;k<3;k++)out[k]*=c.gain[k]
  }
  outliers(mesh,cams,cost)
  const label=seamlessLabels({cost,near,index,labels:K,sample:(l,v,out)=>color(cams[l],cams[l].xy,v,out)})
  // 어느 사진에도 없는 면은 반대쪽의 같은 자리를 찍은 사진으로 채운다.
  let hidden=0,mirrored=0
  for(const l of label)if(l<0)hidden++
  if(hidden){
    const plane=centerPlane(points),back=costs(mesh,cams,plane,head,own)
    for(let f=0;f<count;f++)if(label[f]>=0)for(let l=0;l<K;l++)back[f*K+l]=Infinity
    cams.forEach((c,l)=>{sheets[K+l]=c.mirrored?{...c,xy:c.mirrored}:null})
    const extra=seamlessLabels({cost:back,near,index,labels:K,sample:(l,v,out)=>color(cams[l],cams[l].mirrored,v,out)})
    for(let f=0;f<count;f++)if(extra[f]>=0){label[f]=K+extra[f];mirrored++}
  }

  // 꼭짓점마다 주변 면이 쓰는 사진. 경계의 삼각형 안에서만 두 사진이 섞인다.
  const nodes=points.length/3,uses=Array.from({length:nodes},()=>[]),rgb=new Float32Array(nodes*3),ready=new Uint8Array(nodes)
  for(let f=0;f<count;f++)if(label[f]>=0)for(let k=0;k<3;k++)uses[index[3*f+k]].push(label[f])
  const flat=levels({index,label,uses,sample:(l,v,out)=>color(sheets[l],sheets[l].xy,v,out)})
  // 삼각형의 세 꼭짓점에서 사진 l에 곱할 배율. 그 사진을 쓰지 않는 꼭짓점은 나머지의 평균을 쓴다.
  const lift=(l,v)=>{
    const slots=v.map(i=>flat.at(l,i)),known=slots.filter(i=>i>=0),out=new Float64Array(9)
    for(let c=0;c<3;c++){
      const mean=known.reduce((s,i)=>s+flat.gain[3*i+c],0)/(known.length||1)
      slots.forEach((i,k)=>{out[3*k+c]=Math.exp(i<0?mean:flat.gain[3*i+c])})
    }
    return out
  }
  const links=Array.from({length:nodes},()=>[])
  for(let i=0;i<index.length;i++){
    const a=index[i],b=index[i%3===2?i-2:i+1]
    links[a].push(b);links[b].push(a)
  }
  // 바닥에 닿은 신발의 윤곽에는 바닥 색이 묻는다. 밑창에서는 윤곽에서 더 떨어진 색만 믿는다.
  let bottom=Infinity,top=-Infinity
  for(let i=1;i<points.length;i+=3){bottom=Math.min(bottom,points[i]);top=Math.max(top,points[i])}
  const sole=bottom+.05*(top-bottom),low=v=>points[3*v+1]<sole
  const tone=[0,0,0]
  let queue=[]
  for(let v=0;v<nodes;v++){
    if(!uses[v].length)continue
    let n=0
    for(const l of new Set(uses[v])){
      const s=sheets[l]
      const x=s.xy[3*v],y=s.xy[3*v+1]
      // 배경이 비친 색을 퍼뜨리면 가려진 면 전체가 배경색으로 물든다.
      if(room(s,x,y)<(low(v)?4:1.5)||s.amount[(y|0)*s.width+(x|0)]>.12)continue
      color(s,s.xy,v,tone);n++
      const i=flat.at(l,v)
      for(let k=0;k<3;k++)rgb[3*v+k]+=tone[k]*(i<0?1:Math.exp(flat.gain[3*i+k]))
    }
    if(!n)continue
    for(let k=0;k<3;k++)rgb[3*v+k]/=n
    ready[v]=1;queue.push(v)
  }
  // 남은 곳은 표면을 따라 이웃한 색을 잇는다.
  while(queue.length){
    const next=new Set()
    for(const v of queue)for(const u of links[v])if(!ready[u])next.add(u)
    for(const v of next){
      const known=links[v].filter(u=>ready[u])
      for(const u of known)for(let k=0;k<3;k++)rgb[3*v+k]+=rgb[3*u+k]/known.length
    }
    queue=[...next]
    for(const v of queue)ready[v]=1
  }
  // 몸체와 떨어진 채 어느 사진에도 없는 조각은 전체의 평균색을 쓴다.
  const mean=[0,0,0]
  let known=0,unresolved=0
  for(let v=0;v<nodes;v++)if(ready[v]){known++;for(let k=0;k<3;k++)mean[k]+=rgb[3*v+k]}
  for(let v=0;v<nodes;v++)if(!ready[v]){unresolved++;for(let k=0;k<3;k++)rgb[3*v+k]=known?mean[k]/known:neutral[k]}

  const list=pieces(mesh,label,sheets),plain=[]
  for(let f=0;f<count;f++)if(label[f]<0)plain.push(f)
  const finest=Math.max(...cams.map(c=>c.photo.scale))
  let scale=finest,layout=place(list,plain.length,scale,limit)
  if(!layout){
    let low=0
    for(let i=0;i<14;i++){
      const mid=(low+scale)/2,next=place(list,plain.length,mid,limit)
      if(next){low=mid;layout=next}else scale=mid
    }
    if(!layout)throw Error('사진 색을 담을 공간이 부족합니다.')
    scale=low
  }
  const width=limit,height=layout.height,pixels=new Uint8ClampedArray(4*width*height),filled=new Uint8Array(width*height)
  const out=packed.slice(),uv=out.subarray(count*18)
  const put=(i,r,g,b)=>{pixels[4*i]=r;pixels[4*i+1]=g;pixels[4*i+2]=b;filled[i]=1}
  const main=[0,0,0],other=[0,0,0]
  for(const {p,x:bx,y:by,w:bw,h:bh} of layout.boxes){
    const s=sheets[p.l],xy=s.xy,ox=bx+pad-p.x0*scale,oy=by+pad-p.y0*scale
    let sr=0,sg=0,sb=0,n=0
    for(const f of p.faces){
      const v=[index[3*f],index[3*f+1],index[3*f+2]],q=v.map(i=>[xy[3*i]*scale+ox,xy[3*i+1]*scale+oy])
      q.forEach(([x,y],k)=>{uv[6*f+2*k]=x/width;uv[6*f+2*k+1]=y/height})
      const mixed=[],own=lift(p.l,v),floor=v.every(low)
      for(const l of new Set(v.flatMap(i=>uses[i])))if(l!==p.l){
        const t=sheets[l],shade=lift(l,v)
        // 두 사진의 색이 크게 다르면 섞지 않고 바로 바꾼다. 섞으면 번진 것처럼 보인다.
        let gap=0
        v.forEach((i,j)=>{color(s,xy,i,main);color(t,t.xy,i,other);for(let k=0;k<3;k++)gap+=Math.abs(main[k]*own[3*j+k]-other[k]*shade[3*j+k])/9})
        if(gap<45&&v.every(i=>room(t,t.xy[3*i],t.xy[3*i+1])>2))
          mixed.push([t,shade,...v.map(i=>uses[i].filter(m=>m===l).length/uses[i].length)])
      }
      raster(q[0][0],q[0][1],q[1][0],q[1][1],q[2][0],q[2][1],width,height,.75,(i,a,b,c)=>{
        const gx=i%width,gy=(i-gx)/width
        if(gx<bx||gy<by||gx>=bx+bw||gy>=by+bh)return
        const inner=a>=0&&b>=0&&c>=0
        if(filled[i]&&!inner)return
        const x=(gx+.5-ox)/scale,y=(gy+.5-oy)/scale
        read(s,x,y,main)
        for(let k=0;k<3;k++)main[k]*=s.gain[k]*(a*own[k]+b*own[3+k]+c*own[6+k])
        const edge=room(s,x,y),safe=clamp(floor?(edge-1)/3:edge,0,1)
        if(safe<1)for(let k=0;k<3;k++)main[k]=main[k]*safe+(1-safe)*(a*rgb[3*v[0]+k]+b*rgb[3*v[1]+k]+c*rgb[3*v[2]+k])
        if(mixed.length){
          let r=0,g=0,bl=0,sum=0
          for(const [t,shade,wa,wb,wc] of mixed){
            const m=clamp(a*wa+b*wb+c*wc,0,1)
            if(!m)continue
            read(t,a*t.xy[3*v[0]]+b*t.xy[3*v[1]]+c*t.xy[3*v[2]],a*t.xy[3*v[0]+1]+b*t.xy[3*v[1]+1]+c*t.xy[3*v[2]+1],other)
            for(let k=0;k<3;k++)other[k]*=t.gain[k]*(a*shade[k]+b*shade[3+k]+c*shade[6+k])
            r+=m*other[0];g+=m*other[1];bl+=m*other[2];sum+=m
          }
          const rest=Math.max(0,1-sum)
          main[0]=main[0]*rest+r;main[1]=main[1]*rest+g;main[2]=main[2]*rest+bl
        }
        put(i,...main)
        if(inner){sr+=main[0];sg+=main[1];sb+=main[2];n++}
      })
    }
    // 축소된 텍스처에서 옆 조각의 색이 번지지 않도록 빈 곳을 가까운 색으로 채운다.
    for(let step=0;step<pad;step++){
      const edge=[]
      for(let y=by;y<by+bh;y++)for(let x=bx;x<bx+bw;x++){
        const i=y*width+x
        if(filled[i])continue
        const j=x>bx&&filled[i-1]?i-1:x<bx+bw-1&&filled[i+1]?i+1:y>by&&filled[i-width]?i-width:y<by+bh-1&&filled[i+width]?i+width:-1
        if(j>=0)edge.push(i,j)
      }
      if(!edge.length)break
      for(let e=0;e<edge.length;e+=2)put(edge[e],pixels[4*edge[e+1]],pixels[4*edge[e+1]+1],pixels[4*edge[e+1]+2])
    }
    if(n)for(let y=by;y<by+bh;y++)for(let x=bx;x<bx+bw;x++)if(!filled[y*width+x])put(y*width+x,sr/n,sg/n,sb/n)
  }
  const across=Math.floor(width/cellSize),span=cellSize-3
  plain.forEach((f,i)=>{
    const x0=i%across*cellSize,y0=layout.base+Math.floor(i/across)*cellSize
    for(let k=0;k<3;k++){
      uv[6*f+2*k]=(x0+1.5+(k===1?span:0))/width
      uv[6*f+2*k+1]=(y0+1.5+(k===2?span:0))/height
    }
    for(let y=0;y<cellSize;y++)for(let x=0;x<cellSize;x++){
      let b=Math.max(0,(x-1)/span),c=Math.max(0,(y-1)/span)
      if(b+c>1){const d=b+c;b/=d;c/=d}
      const at=k=>(1-b-c)*rgb[3*index[3*f]+k]+b*rgb[3*index[3*f+1]+k]+c*rgb[3*index[3*f+2]+k]
      put((y0+y)*width+x0+x,at(0),at(1),at(2))
    }
  })
  for(let i=3;i<pixels.length;i+=4)pixels[i]=255
  // 방향별 사진과, 이웃한 사진으로 넘어갈 때 무늬가 옮겨 갈 자리.
  let faceBoard
  const around=()=>{
    const ring=cams.filter(c=>!c.extra),bits=sight(mesh,ring),{inside,places,scale,...board}=sheet(ring,limit),view=facing(points,ring)
    // 머리와 등에서 더 찍은 사진으로 칠한 조각은 어느 쪽에서 보든 구운 색을 쓴다. 면마다 바꾸면 경계가 톱니처럼 보인다.
    for(let f=0;f<count;f++)if(own?.[f]&&cams[label[f]]?.extra)bits[f]=0
    faceBoard={...board,places,scale}
    return {sight:bits,...board,...view,glide:glide(mesh,bits,{...board,inside},view,ring.map(c=>c.confidence>0))}
  }
  return {packed:out,data:pixels,width,height,...angles&&{angles:around(),board:faceBoard,cams:cams.filter(c=>!c.extra)},
    stats:{vertices:nodes,photo:count-hidden,mirrored,inferred:hidden-mirrored,unresolved,pieces:list.length,scale}}
}
