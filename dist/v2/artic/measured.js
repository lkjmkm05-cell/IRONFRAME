// 윤곽이 날개와 겹쳐 팔을 나누지 못했을 때, 사진에서 잰 팔(limb/arms.js)로 관절과 자르는 면을 정한다.
import {walkable} from './stride.js'
const sides=['R','L'],mid=(a,b)=>(a+b)/2
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))

// 옆 사진에서는 팔의 뒷면만 또렷하다. 앞면은 날개 앞을 비운 형상에서 잰다.
function thicken(list,packed){
  const step=(list.at(-1).y-list[0].y)/Math.max(1,list.length-1),front=list.map(()=>[])
  for(let k=0;k<packed.length/24*9;k+=3){
    const i=Math.round((packed[k+1]-list[0].y)/step),b=list[i]
    if(b&&packed[k]>b.left&&packed[k]<b.right&&packed[k+2]>b.back)front[i].push(packed[k+2])
  }
  return list.map((b,i)=>{
    const near=front.slice(Math.max(0,i-4),i+5).flat().sort((x,y)=>x-y)
    return near.length?{...b,front:Math.max(b.back+.4*(b.right-b.left),near[near.length*.9|0])}:b
  })
}

// 꼭대기에서 내려오며 가운데 덩어리의 폭과 뒷면을 따라간다. 갑자기 넓어지는 곳부터는 어깨와 등짐이다.
function crown(packed,{pins,height,ground}){
  const step=.01*height,top=ground+height,[x0,low]=pins.head,rows=[]
  for(let k=0;k<packed.length/24*9;k+=3){
    const i=Math.floor((top-packed[k+1])/step)
    if(i>=0&&packed[k+1]>low&&Math.abs(packed[k]-x0)<.2*height)(rows[i]??=[]).push([packed[k]-x0,packed[k+2]])
  }
  let half=0,back=Infinity
  for(const row of rows){
    if(!row)break
    const xs=row.map(v=>Math.abs(v[0])).sort((a,b)=>a-b)
    // 안테나처럼 떨어져 선 것은 이어진 데까지만 본다.
    let w=xs[0]
    for(const x of xs){if(x-w>.025*height)break;w=x}
    if(half>.015*height&&w>1.5*half)break
    const rear=Math.min(...row.filter(v=>Math.abs(v[0])<=w).map(v=>v[1]))
    half=Math.max(half,w)
    // 머리 뒤의 등짐이 같은 높이에 들어오면 뒷면이 갑자기 물러난다.
    if(rear>back-.03*height)back=Math.min(back,rear)
    else if(back===Infinity)back=rear
  }
  return {headHalf:clamp(1.3*half,.045*height,.085*height),headBack:Number.isFinite(back)?back-.02*height:undefined}
}

export function attach(rig,found,packed){
  const a=rig.anatomy,{height,ground,pins,cuts,covers}=rig,count=a.gaps.length,step=height/count
  const row=y=>clamp(Math.floor((y-ground)/step),0,count-1)
  const arms=Object.fromEntries(sides.map(s=>[s,thicken(found[s],packed)]))
  const leaning=sides.some(s=>{const b=arms[s],c=b.at(-1),d=b[b.length>>2];return (s==='R'?-1:1)*(mid(d.left,d.right)-mid(c.left,c.right))>step})
  const tip=Math.max(...sides.map(s=>arms[s].at(-1).y))
  a.gaps=a.gaps.map(g=>g?.slice()??a.defaultGap.slice())
  a.defaultGap=a.defaultGap.slice()
  a.armRear={R:null,L:null};a.joinedArms=true;a.freed=[...sides];a.measured=true
  for(const [j,s] of sides.entries()){
    const list=arms[s],sign=s==='R'?-1:1,inner=b=>sign<0?b.right:b.left
    const at=y=>list.reduce((p,c)=>Math.abs(c.y-y)<Math.abs(p.y-y)?c:p)
    const low=list[0],high=list.at(-1),wide=list.map(b=>b.right-b.left).sort((x,y)=>x-y)[list.length>>1]
    const shoulder=tip+.55*wide,reach=shoulder-low.y
    const elbow=shoulder-.43*reach,wrist=low.y+.22*reach,e=at(elbow),w=at(wrist)
    const x=b=>mid(b.left,b.right),z=b=>mid(b.back,b.front)
    // 팔이 바깥으로 벌어졌으면 어깨 관절은 보이는 팔보다 몸통 쪽에 있다.
    pins['arm'+s]=[leaning?inner(high):x(high),shoulder,z(high)]
    pins['fore'+s]=[x(e),elbow,z(e)]
    pins['hand'+s]=[x(w),wrist,z(w)]
    for(const [k,b] of [['arm',high],['fore',e],['hand',w]]){
      const size=b.right-b.left
      covers[k+s]=[.36*size,.34*size,.3*(b.front-b.back)]
    }
    a.defaultGap[j]=inner(high)-sign*.01*height
    a.armRear[s]=Array.from({length:count},(_,i)=>{
      const y=ground+(i+.5)*step,b=at(y)
      a.gaps[i][j]=y>high.y?a.defaultGap[j]:inner(b)-sign*.01*height
      if(y<low.y-3*step)return null
      // 팔 옆은 이미 날개까지 비어 있으므로 깊이로만 가른다. 어깨 위로는 마지막 팔의 뒷면을 그대로 올린다.
      return [b.back-.006*height,sign*x(b)+height,z(b)]
    })
    cuts[s]={...cuts[s],end:low.y-1.6*step,start:high.y,armWidth:wide,inner:a.defaultGap[j],edge:a.defaultGap[j]}
  }
  // 목도 잰 어깨 높이에서 다시 정한다.
  pins.head[1]=mid(pins.armR[1],pins.armL[1])+.03*height
  Object.assign(a,crown(packed,rig))
  return Object.assign(rig,walkable(rig))
}
