// 팔 바로 뒤에 넓은 날개가 있으면 윤곽만으로는 팔과 날개가 한 덩어리가 된다.
// 날개는 기체의 가장 바깥에 보이므로 그 색을 먼저 찾고, 날개 앞에 놓인 다른 색을 팔로 잰다.
// 정면 사진이 팔의 좌우를, 옆 사진이 팔의 앞뒤를 알려 준다.
import {distanceImage} from '../reconstruction/visual-hull.js'
import {project,lab,apart,mainColour,grow} from '../head/outline.js'
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1]
const levels=160

// 어깨에서 손 높이까지 윤곽의 바깥 가장자리에 가장 많은 색
function plate(view,sign,body){
  const {width:w,mask}=view,seeds=[]
  for(let y=body.ground+.45*body.height;y<body.ground+.82*body.height;y+=body.height/300){
    const v=Math.floor(project(view,body.x,y,body.z)[1])
    if(v<0||v>=view.height)continue
    let u=sign<0?0:w-1
    while(u>=0&&u<w&&!mask[v*w+u])u-=sign
    for(let d=4;d<14;d++){const k=u-sign*d;if(k>=0&&k<w&&mask[v*w+k])seeds.push(v*w+k)}
  }
  const main=seeds.length>300?mainColour(view,seeds):null
  if(!main||main.share<.8)return null
  const own=grow(view,seeds,main.colour,{inside:()=>true,limit:14,jump:3}).mask
  return {colour:main.colour,mask:close(own,w,view.height,Math.max(2,Math.round(view.height/170)))}
}
// 날개에 새겨진 가는 선을 메운다.
function close(mask,width,height,reach){
  const w=width+2,near=distanceImage({width,height,mask}),wide=new Uint8Array(mask.length)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)wide[y*width+x]=near[(y+1)*w+x+1]>-reach?1:0
  const deep=distanceImage({width,height,mask:wide}),out=mask.slice()
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(deep[(y+1)*w+x+1]>reach)out[y*width+x]=1
  return out
}
// 높이마다 바깥에서 안쪽으로 훑어 날개 다음에 처음 나오는 다른 색의 구간을 찾는다.
// own은 정면에서 본 그 높이의 팔 색이다. 옆에서 팔 뒤로 보이는 몸통을 팔로 재지 않게 한다.
function runs(view,wing,point,from,to,step,own){
  const {width:w,height:h,mask,rgba}=view,kind=t=>{
    const [u,v]=project(view,...point(t)),x=Math.floor(u),y=Math.floor(v)
    if(x<0||y<0||x>=w||y>=h||!mask[y*w+x])return 0
    const c=lab(rgba,y*w+x)
    // 어두운 틈과 그늘도 팔의 경계다.
    if(wing.mask[y*w+x]||apart(c,wing.colour)<14)return 1
    return c[0]<14||own&&!own.some(k=>apart(c,k)<18)?3:2
  }
  const out=[],dir=Math.sign(to-from)
  let start=null,miss=0,behind=0,last=0
  for(let t=from;dir*(to-t)>0;t+=dir*step){
    const k=kind(t)
    if(k===2){if(start===null){start=t;last=behind}miss=0}
    else{
      // 날개 위에 그려진 가는 선은 건너뛴다.
      if(start!==null&&++miss>3){
        const end=t-dir*miss*step
        if(Math.abs(end-start)>4*step)out.push({from:start,to:end,behind:last})
        start=null
      }
      if(k===1)behind++
    }
  }
  return out
}
// 위아래로 이어지는 구간만 남긴다. 어깨 장갑과 몸통에 붙은 높이는 너무 넓어 빠진다.
function chain(rows,height){
  const fits=r=>Math.abs(r.to-r.from)>.025*height&&Math.abs(r.to-r.from)<.17*height
  let best=[]
  const live=[]
  for(const [i,list] of rows.entries())for(const r of list){
    if(!fits(r))continue
    const a=Math.min(r.from,r.to),b=Math.max(r.from,r.to),item={i,a,b,behind:r.behind}
    let host=null
    for(const c of live){
      const p=c.at(-1)
      if(i-p.i>0&&i-p.i<=5&&Math.min(b,p.b)-Math.max(a,p.a)>.4*Math.min(b-a,p.b-p.a)&&(!host||c.length>host.length))host=c
    }
    if(host)host.push(item);else live.push([item])
  }
  const worth=c=>c.length+.5*c.filter(r=>r.behind>3).length
  for(const c of live)if(!best.length||worth(c)>worth(best))best=c
  return best
}
// 튀는 줄은 위아래 다섯 줄의 가운데값으로 거른다.
const smooth=list=>list.map(r=>{
  const near=list.filter(q=>Math.abs(q.i-r.i)<=3)
  return {...r,a:median(near.map(q=>q.a)),b:median(near.map(q=>q.b))}
})

// body는 {x,z,ground,height}다. 양팔을 모두 찾지 못하면 null이다.
export function measureArms(views,body){
  const view=slot=>views.find(v=>v.slot===slot),front=view(1)
  if(!front)return null
  const {height:h,ground}=body,y=i=>ground+(i+.5)*h/levels,out={},plates={}
  for(const [s,sign,slot] of [['R',-1,3],['L',1,7]]){
    const side=view(slot),wing=plate(front,sign,body)
    if(!side||!wing)return null
    const scan=(v,wing,low,high,point,from,to,own)=>smooth(chain(Array.from({length:levels},(_,i)=>i<low||i>high?[]:runs(v,wing,t=>point(t,y(i)),from,to,h/500,own?.(i))),h))
    const beside=sideColour(side,wing)
    // 위아래 몇 줄의 팔 색을 함께 본다.
    const shades=i=>wide.filter(r=>Math.abs(r.i-i)<=4).flatMap(r=>[.15,.3,.45,.6,.75,.9].flatMap(t=>{
      const [u,v]=project(front,r.a+(r.b-r.a)*t,y(r.i),z(y(r.i))),k=Math.floor(v)*front.width+Math.floor(u)
      return front.mask[k]?[lab(front.rgba,k)]:[]
    }))
    let x=()=>body.x+sign*.25*h,z=()=>body.z,wide=[],deep=[]
    // 원근 때문에 좌우는 깊이를, 앞뒤는 좌우를 알아야 정확하다. 두 번 번갈아 잰다.
    for(let n=0;n<2;n++){
      wide=scan(front,wing,.3*levels,.88*levels,(t,y)=>[t,y,z(y)],body.x+sign*.6*h,body.x+sign*.04*h)
      if(wide.length<.1*levels)return null
      x=track(wide,y)
      deep=scan(side,beside,wide[0].i,wide.at(-1).i,(t,y)=>[x(y),y,t],body.z-.6*h,body.z+.5*h,shades)
      if(deep.length<.1*levels)return null
      z=track(deep,y)
    }
    // 날개 무늬나 몸에서 먼 장갑을 팔로 잡지 않는다. 팔의 바깥으로 날개가 이어져 보여야 한다.
    const size=list=>median(list.map(r=>r.b-r.a)),far=Math.abs(median(wide.map(r=>(r.a+r.b)/2))-body.x)
    if(wide.filter(r=>r.behind>3).length<.7*wide.length||size(wide)<.06*h||size(deep)<.045*h||deep.length<.5*wide.length||far>.32*h)return null
    // 높이마다 팔을 감싸는 상자
    const edge=(list,k)=>v=>track(list.map(r=>({i:r.i,a:r[k],b:r[k]})),y)(v)
    const back=edge(deep,'a'),face=edge(deep,'b'),a=edge(wide,'a'),b=edge(wide,'b')
    out[s]=[]
    for(let i=wide[0].i;i<=wide.at(-1).i;i++)out[s].push({y:y(i),left:a(y(i)),right:b(y(i)),back:back(y(i)),front:face(y(i))})
    plates[s]=wing.mask
  }
  // 양팔은 비슷한 높이에서 시작하고 끝난다. 한쪽만 날개 무늬나 장갑을 잡은 것은 쓰지 않는다.
  if([0,-1].some(k=>Math.abs(out.R.at(k).y-out.L.at(k).y)>.08*h))return null
  return {arms:out,plates}
}
// 옆 사진은 빛이 달라 같은 날개도 색이 조금 다르다. 정면의 날개 색과 가장 가까운 넓은 색을 쓴다.
function sideColour(view,wing){
  const list=[]
  for(let i=0;i<view.mask.length;i+=7)if(view.mask[i]&&apart(lab(view.rgba,i),wing.colour)<16)list.push(i)
  const c=list.length>50?mainColour(view,list).colour:wing.colour
  return {colour:c,mask:new Uint8Array(view.mask.length)}
}
const track=(list,y)=>v=>{
  const b=list.find(r=>y(r.i)>=v)??list.at(-1),a=list.findLast(r=>y(r.i)<=v)??list[0]
  const t=a===b||a.i===b.i?0:(v-y(a.i))/(y(b.i)-y(a.i)),mid=r=>(r.a+r.b)/2
  return mid(a)+(mid(b)-mid(a))*clamp(t,0,1)
}
// 정면에서 날개가 보이면 카메라와 날개 사이는 비어 있다. 팔 옆에 채워진 두께를 날개까지 깎는다.
export function uncover(field,{size,extent},views,{arms,plates},body){
  const front=views.find(v=>v.slot===1),{width:w,height:h}=front,step=2*extent/(size-1)
  const unit=Math.abs(project(front,body.x,body.ground+body.height,body.z)[1]-project(front,body.x,body.ground,body.z)[1])/body.height
  let cut=0
  for(const s of ['R','L']){
    const list=arms[s],sign=s==='R'?-1:1,near=distanceImage({width:w,height:h,mask:plates[s]})
    const low=list[0].y,high=list.at(-1).y,at=v=>list[clamp(Math.round((v-low)/(high-low||1)*(list.length-1)),0,list.length-1)]
    for(let n=0;n<field.length;n++){
      if(field[n]<=0)continue
      const x=n%size*step-extent,y=(n/size|0)%size*step-extent,z=(n/size/size|0)*step-extent
      if(sign*(x-body.x)<0||y<low-.06*body.height||y>high+.12*body.height)continue
      // 팔을 가르는 면보다 조금 더 뒤까지 비워야 날개의 겉면이 팔에 얇게 딸려 가지 않는다.
      const back=at(y).back-.022*body.height
      if(z<back)continue
      const [u,v]=project(front,x,y,z),i=Math.floor(u),j=Math.floor(v)
      if(i<0||j<0||i>=w||j>=h)continue
      const inside=near[(j+1)*(w+2)+i+1]
      if(inside<1)continue
      const stay=Math.max(1-inside,unit*(back-z))
      if(stay<field[n]){if(stay<=0)cut++;field[n]=stay}
    }
  }
  return cut
}
