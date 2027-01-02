// 윤곽만으로 깎은 팔은 옆 사진에서 뒤에 겹쳐 보이는 몸통만큼 두껍다.
// 옆 사진에서 팔의 앞뒤 경계를 찾아 마스크로 만든다. 사람이 사진 위에서 고칠 수 있게 화소로 돌려준다.
import {project,lab,apart} from '../head/outline.js'
import {distanceImage} from '../reconstruction/visual-hull.js'
import {classifier} from '../artic/divisions.js'
import {inside} from '../artic/areas.js'
const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1]
const parts=['arm','fore','hand'],sides=[['R',-1,3],['L',1,7]]
const STEP=1/360 // 키를 나눈 칸. 높이와 앞뒤에 함께 쓴다.

// 지금 팔로 나뉜 면이 차지하는 자리를 높이마다 잰다. 진짜 팔은 반드시 이 안에 있다.
export function regions(packed,{rig,labels}){
  const out={},{height:h,pins,keys}=rig,step=h*STEP
  for(const [s,sign,slot] of sides){
    const own=new Set(parts.map(k=>keys.indexOf(k+s))),faces=[]
    for(let f=0;f<labels.length;f++)if(own.has(labels[f]))faces.push(9*f)
    if(!faces.length)continue
    let low=Infinity
    for(const f of faces)low=Math.min(low,packed[f+1],packed[f+4],packed[f+7])
    // 어깨 장갑을 가르는 높이까지가 팔이다(artic/divisions.js).
    const high=pins['arm'+s][1]-.22*(pins['arm'+s][1]-pins['fore'+s][1]),count=Math.round((high-low)/step)
    if(count<40)continue
    const rows=Array.from({length:count},(_,i)=>({y:low+(i+.5)*step,left:Infinity,right:-Infinity,back:Infinity,front:-Infinity}))
    for(const f of faces)for(let k=f;k<f+9;k+=3){
      const c=Math.floor((packed[k+1]-low)/step)
      for(let i=Math.max(0,c-3);i<=Math.min(count-1,c+3);i++){
        const r=rows[i]
        r.left=Math.min(r.left,packed[k]);r.right=Math.max(r.right,packed[k])
        r.back=Math.min(r.back,packed[k+2]);r.front=Math.max(r.front,packed[k+2])
      }
    }
    if(rows.some(r=>!(r.right>r.left)))continue
    out[s]={side:s,sign,slot,rows,low,high,step}
  }
  return out
}

// 정면 사진에서 본 그 높이의 팔 색과 몸통 색
function shades(front,{rows,sign},middle){
  if(!front)return null
  const take=(r,from,to)=>{
    const list=[]
    for(let t=.15;t<.9;t+=.14){
      const [u,v]=project(front,from+(to-from)*t,r.y,(r.back+r.front)/2),i=Math.floor(v)*front.width+Math.floor(u)
      if(front.mask[i])list.push(lab(front.rgba,i))
    }
    return list
  }
  const own=rows.map(r=>take(r,r.left,r.right)),body=rows.map(r=>take(r,sign<0?r.right:r.left,middle))
  const around=(list,i)=>list.slice(Math.max(0,i-6),i+7).filter((_,k)=>k%3===0).flat()
  return rows.map((_,i)=>({own:around(own,i),body:around(body,i)}))
}
const nearest=(c,list)=>list.reduce((a,b)=>Math.min(a,apart(c,b)),60)

// 행마다 뒤쪽과 앞쪽 경계를 한 쌍으로 고른다. 색이 뚜렷이 바뀌는 곳을 지나면서 위아래로 매끄럽고,
// 앞뒤 두께가 정면에서 본 폭과 크게 다르지 않은 쌍을 동적 계획법으로 찾는다.
export function findArm(view,front,region,middle){
  const {rows,step}=region,R=rows.length
  const origin=Math.min(...rows.map(r=>r.back))-4*step,M=Math.ceil((Math.max(...rows.map(r=>r.front))-origin)/step)+5
  const x=r=>(r.left+r.right)/2,strip=rows.map(r=>Array.from({length:M},(_,i)=>{
    const [u,v]=project(view,x(r),r.y,origin+i*step),k=Math.floor(v)*view.width+Math.floor(u)
    return u>=0&&v>=0&&u<view.width&&v<view.height&&view.mask[k]?lab(view.rgba,k):null
  }))
  const mean=(r,a,b)=>{
    const s=[0,0,0];let n=0,gone=0
    for(let d=-1;d<=1;d++)for(let i=a;i<=b;i++){
      const row=strip[r+d]
      if(!row)continue
      const c=row[i]
      if(c){n++;for(let k=0;k<3;k++)s[k]+=c[k]}else gone++
    }
    return gone>=n?null:s.map(v=>v/n)
  }
  const edge=strip.map((_,r)=>Float32Array.from({length:M},(_,i)=>{
    const a=mean(r,i-3,i-1),b=mean(r,i+1,i+3)
    if(!a&&!b)return -1
    if(!a||!b)return 1
    return Math.min(1,Math.hypot(.7*(a[0]-b[0]),a[1]-b[1],a[2]-b[2])/22)
  }))
  // 팔 색에 가까우면 양수, 몸통 색에 가까우면 음수. 행마다 쌓아 두면 구간의 합을 바로 얻는다.
  const tone=shades(front,region,middle),sum=strip.map((row,r)=>{
    const out=new Float32Array(M+1)
    for(let i=0;i<M;i++){
      const c=row[i];let v=c?0:-1
      if(c&&tone?.[r].own.length)v=Math.max(-1,Math.min(1,(nearest(c,tone[r].body)-nearest(c,tone[r].own))/12))
      out[i+1]=out[i]+v
    }
    return out
  })
  const want=rows.map((_,r)=>Math.max(16,Math.min(60,median(rows.slice(Math.max(0,r-5),r+6).map(q=>q.right-q.left))/step)))
  const thin=11,K=75,size=M*K
  let next=new Float32Array(size)
  const links=[]
  for(let r=R-1;r>=0;r--){
    const score=new Float32Array(size).fill(-1e9),link=new Int32Array(size).fill(-1)
    const first=Math.max(1,Math.floor((rows[r].back-origin)/step)-3),last=Math.min(M-2,Math.ceil((rows[r].front-origin)/step)+3)
    for(let a=first;a<=last-thin;a++)for(let k=0;k<K;k++){
      const b=a+k+thin
      if(b>last)break
      let best=r===R-1?0:-1e9,to=-1
      if(r<R-1)for(let p=-3;p<=3;p++)for(let q=-3;q<=3;q++){
        const a2=a+p,k2=k+q-p
        if(a2<0||a2>=M||k2<0||k2>=K)continue
        const v=next[a2*K+k2]-.1*(Math.abs(p)+Math.abs(q))
        if(v>best){best=v;to=a2*K+k2}
      }
      if(best<-1e8)continue
      const w=(k+thin-want[r])/want[r]
      score[a*K+k]=best+edge[r][a]+edge[r][b]-.9*w*w+.6*(sum[r][b]-sum[r][a])/want[r]
      link[a*K+k]=to
    }
    links[r]=link;next=score
  }
  let at=0
  for(let i=1;i<size;i++)if(next[i]>next[at])at=i
  if(next[at]<-1e8)return null
  const path=[]
  let strong=0
  for(let r=0;r<R;r++){
    const a=at/K|0,b=a+at%K+thin
    path.push([origin+a*step,origin+b*step])
    strong+=(edge[r][a]>.35)+(edge[r][b]>.35)
    at=links[r][at]
  }
  return {path,sure:strong/(2*R)}
}

// 찾은 경계를 사진 화소의 다각형으로 옮긴다. 위아래 끝은 팔 밖으로 조금 늘여 잘리지 않게 한다.
export function polygon(view,{rows,step},path){
  const at=(i,k,dy=0)=>project(view,(rows[i].left+rows[i].right)/2,rows[i].y+dy,path[i][k]).slice(0,2)
  const n=rows.length-1,up=12*step,down=-6*step
  return [at(0,0,down),...rows.map((_,i)=>at(i,0)),at(n,0,up),at(n,1,up),...rows.map((_,i)=>at(n-i,1)),at(0,1,down)]
}

// 삼각형들이 사진에서 덮는 화소
function cover(view,packed,faces){
  const {width:w,height:h}=view,out=new Uint8Array(w*h)
  for(const f of faces){
    const [a,b,c]=[0,3,6].map(k=>project(view,packed[f+k],packed[f+k+1],packed[f+k+2]))
    const det=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    if(Math.abs(det)<1e-9)continue
    const x1=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0]))),y1=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])))
    for(let y=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));y<=y1;y++)for(let x=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));x<=x1;x++){
      const r=((x+.5-a[0])*(c[1]-a[1])-(y+.5-a[1])*(c[0]-a[0]))/det,s=((b[0]-a[0])*(y+.5-a[1])-(b[1]-a[1])*(x+.5-a[0]))/det
      if(r>=-.05&&s>=-.05&&r+s<=1.05)out[y*w+x]=1
    }
  }
  return out
}

// 양팔의 처음 선. 한쪽이라도 팔의 자리를 모르면 그쪽은 빠진다.
// 돌려주는 mask는 옆 사진의 화소이고 box는 팔 둘레를 보여 줄 자리다.
export function propose(packed,plan,views){
  const {rig,labels}=plan,found=regions(packed,plan),front=views.find(v=>v.slot===1),out=[]
  for(const [s] of sides){
    const region=found[s],view=region&&views.find(v=>v.slot===region.slot)
    if(!view)continue
    const own=[],rest=[],hand=[]
    for(let f=0;f<labels.length;f++){
      const key=rig.keys[labels[f]]
      if(key.at(-1)===s&&parts.includes(key.slice(0,-1))){own.push(9*f);if(key[0]==='h')hand.push(9*f)}
      // 반대쪽 팔과 등 뒤의 날개도 겹쳐 보이면 팔 화소가 아닐 수 있다.
      else rest.push(9*f)
    }
    const hull=cover(view,packed,own),other=cover(view,packed,rest),palm=cover(view,packed,hand),{width:w,height:h}=view
    const line=findArm(view,front,region,rig.pins.root[0]),mask=new Uint8Array(w*h)
    if(line){
      const hit=inside(polygon(view,region,line.path))
      for(let i=0;i<mask.length;i++)if(hull[i]&&view.mask[i]&&hit(i%w+.5,(i/w|0)+.5))mask[i]=1
      // 뒤에 아무것도 겹치지 않는 자리에 보이는 손은 모두 팔이다. 벌어진 손가락을 잃지 않는다.
      for(let i=0;i<mask.length;i++)if(palm[i]&&view.mask[i]&&!other[i])mask[i]=1
    }
    let x0=w,y0=h,x1=0,y1=0
    for(let i=0;i<hull.length;i++)if(hull[i]){const x=i%w,y=i/w|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
    out.push({side:s,slot:region.slot,width:w,height:h,mask,hull,box:[x0,y0,x1,y1],found:!!line,rgba:view.rgba,allow:view.mask})
  }
  return out
}

// 확인한 선 밖의 살을 깎는다. lines는 {side, slot, mask}의 배열이다.
// 어깨와 몸통, 날개는 건드리지 않고 팔로 나뉘는 칸만 깎는다.
// 깎은 것이 있으면 팔 관절을 새 팔의 앞뒤 가운데로 옮긴 rig를, 없으면 null을 돌려준다.
export function trim(field,{size,extent},packed,plan,views,lines){
  const found=regions(packed,plan),at=classifier(plan.rig),unit=2*extent/(size-1),work={}
  for(const {side,mask} of lines){
    const region=found[side],view=region&&views.find(v=>v.slot===region.slot)
    if(!view||mask.length!==view.width*view.height)continue
    const {rows}=region,{width:w}=view,hit=(x,y,z)=>{const [u,v]=project(view,x,y,z);return u>=0&&u<w&&mask[Math.floor(v)*w+Math.floor(u)]}
    // 선이 끊긴 높이를 깎으면 팔이 끊어진다. 그 높이는 그대로 둔다.
    const runs=rows.map(r=>{let n=0,sum=0;for(let z=r.back;z<r.front;z+=region.step)if(hit((r.left+r.right)/2,r.y,z)){n++;sum+=z}return {wide:n*region.step/plan.rig.height,z:sum/n}})
    const keep=runs.map(r=>r.wide<.02)
    if(keep.filter(Boolean).length>.5*rows.length)continue
    work[side]={view,region,keep,runs,near:distanceImage({width:w,height:view.height,mask})}
  }
  let cut=0
  const gone=new Map() // 앞뒤로 한 줄씩, 깎기 전의 값
  for(let n=0;n<field.length;n++){
    if(field[n]<=0)continue
    const x=n%size*unit-extent,y=(n/size|0)%size*unit-extent,z=(n/size/size|0)*unit-extent
    const key=at(x,y,z),job=work[key.at(-1)]
    if(!job||!parts.includes(key.slice(0,-1)))continue
    const {view,region,keep,near}=job,i=Math.floor((y-region.low)/region.step)
    if(keep[Math.max(0,Math.min(keep.length-1,i))])continue
    const [u,v]=project(view,x,y,z),p=Math.floor(u),q=Math.floor(v)
    if(p<0||q<0||p>=view.width||q>=view.height)continue
    // 윤곽을 교차할 때와 같이 경계까지의 화소 거리를 쓴다. 깎은 면이 계단지지 않는다.
    const d=near[(q+1)*(view.width+2)+p+1]
    if(d>=field[n])continue
    if(d<=0){
      cut++
      // 팔 뒤에 날개가 바짝 붙은 기체에서는 얇은 날개까지 뚫리지 않게 뒷면을 지킨다.
      if(plan.rig.anatomy?.armRear?.[key.at(-1)]){
        const line=n%(size*size)
        if(!gone.has(line))gone.set(line,[])
        gone.get(line).push([n,field[n]])
      }
    }
    field[n]=d
  }
  for(const [line,cells] of gone){
    let solid=0
    for(let n=line;n<field.length;n+=size*size)if(field[n]>0)solid++
    for(const [n,value] of cells.slice(0,Math.max(0,2-solid)))field[n]=value
  }
  if(!cut)return null
  const rig=structuredClone(plan.rig)
  for(const [s,{region,runs,keep}] of Object.entries(work))for(const k of parts){
    const pin=rig.pins[k+s],i=Math.max(0,Math.min(runs.length-1,Math.floor((pin[1]-region.low)/region.step)))
    const near=runs.filter((r,n)=>!keep[n]&&Math.abs(n-i)<=5)
    if(near.length)pin[2]=median(near.map(r=>r.z))
  }
  return rig
}
