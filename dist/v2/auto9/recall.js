import {carve} from '../reconstruction/visual-hull.js'
import {closeUp} from './holes.js'
import {orbit} from './orbit.js'
import {scaled} from './order.js'

// 배경 분리 AI가 지운 부품을 다른 사진으로 찾아 되살린다. 한 장에서 지워진 부품은 모든 사진의
// 교집합에서 사라지고, 끝이 지워지면 카메라 위치까지 틀어져 얼굴과 팔의 무늬도 늘어진다.
//
// 다른 사진이 모두 기체라고 하는 자리라도 윤곽으로는 알 수 없는 진짜 틈일 수 있다.
// 그래서 색이 배경이나 배경의 그림자와 다른 덩어리만 후보로 남긴다.
const top=8,extent=.68,different=12,smallest=2e-4

// 위치마다 가장 약한 사진과 그다음 약한 사진의 여유(픽셀)를 구해, 한 장만 반대하는 자리를 그 사진에 찍는다.
function lonely(views,solved,size){
  const n=size**3,step=2*extent/(size-1),least=new Float32Array(n).fill(Infinity),next=new Float32Array(n).fill(Infinity),who=new Int8Array(n)
  views.forEach((v,i)=>{
    if(!v)return
    const field=carve([{...v,matrix:solved[i].matrix,confidence:1}],{size,extent})
    for(let j=0;j<n;j++){
      if(field[j]<least[j]){next[j]=least[j];least[j]=field[j];who[j]=i}
      else if(field[j]<next[j])next[j]=field[j]
    }
  })
  const marks=views.map(v=>v&&new Uint8Array(v.width*v.height))
  for(let j=0;j<n;j++){
    if(least[j]>0||next[j]<2||who[j]===top)continue
    const {width:w,height:h}=views[who[j]],m=solved[who[j]].matrix
    const x=j%size*step-extent,y=(j/size|0)%size*step-extent,z=(j/(size*size)|0)*step-extent
    const d=m[3]*x+m[7]*y+m[11]*z+m[15]
    const u=((m[0]*x+m[4]*y+m[8]*z+m[12])/d+1)*w/2,v=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)*h/2
    const r=Math.ceil(Math.hypot(m[0],m[4],m[8])*w/4*step/d)
    for(let b=Math.max(0,Math.floor(v-r));b<=Math.min(h-1,v+r);b++)
      for(let a=Math.max(0,Math.floor(u-r));a<=Math.min(w-1,u+r);a++)marks[who[j]][b*w+a]=1
  }
  return marks
}

// 같은 높이의 배경 견본과 비교한다. 배경보다 어둡기만 한 색은 그림자로 본다.
export function odd({width:w,height:h,mask,rgba},mark){
  const near=new Uint8Array(w*h),rows=new Map()
  for(let i=0;i<mask.length;i++)if(mask[i]){
    const x=i%w
    for(const [a,b] of [[-6,0],[6,0],[0,-6],[0,6],[-4,-4],[4,-4],[-4,4],[4,4]])
      if(x+a>=0&&x+a<w&&i+a+b*w>=0&&i+a+b*w<w*h)near[i+a+b*w]=1
  }
  function backdrop(y){
    const band=y>>4
    if(!rows.has(band)){
      const all=[]
      for(let b=Math.max(0,16*band-24);b<Math.min(h,16*band+40);b+=3)for(let x=0;x<w;x+=3){
        const i=b*w+x
        if(!mask[i]&&!mark?.[i]&&!near[i])all.push(4*i)
      }
      const skip=Math.max(1,all.length/240|0)
      rows.set(band,all.filter((_,i)=>i%skip===0))
    }
    return rows.get(band)
  }
  return i=>{
    const list=backdrop(i/w|0),[r,g,b]=[rgba[4*i],rgba[4*i+1],rgba[4*i+2]]
    if(list.length<20)return false
    let same=0
    for(const k of list){
      const R=rgba[k],G=rgba[k+1],B=rgba[k+2]
      const shade=Math.min(1,Math.max(.35,(r*R+g*G+b*B)/(R*R+G*G+B*B||1)))
      if((r-shade*R)**2+(g-shade*G)**2+(b-shade*B)**2<different**2)same++
    }
    return same<.03*list.length
  }
}

// 사진마다 되살릴 후보 덩어리 {index, pixels}. 큰 것부터 돌려준다.
export function missing(views,solved,size=112){
  const found=[]
  lonely(views,solved,size).forEach((mark,index)=>{
    if(!mark||index===top)return
    const view=views[index],{width:w,height:h,mask}=view,n=w*h,strange=odd(view,mark),state=new Uint8Array(n)
    for(let i=0;i<n;i++)if(mark[i]&&!mask[i]&&strange(i))state[i]=1
    for(let start=0;start<n;start++){
      if(state[start]!==1)continue
      const pixels=[start]
      state[start]=2
      for(let t=0;t<pixels.length;t++){
        const i=pixels[t],x=i%w
        for(const k of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(k>=0&&k<n&&state[k]===1){state[k]=2;pixels.push(k)}
      }
      if(pixels.length>=smallest*n)found.push({index,pixels,strange})
    }
  })
  return found.sort((a,b)=>b.pixels.length-a.pixels.length)
}

// 흐릿한 끝부분은 다른 사진이 가리키는 자리보다 넓다. 색이 배경과 다른 데까지 번져 나가되
// 처음의 여덟 배를 넘으면 배경의 다른 물건으로 샌 것이므로 넓히지 않는다.
export function spread(view,{pixels,strange}){
  const {width:w,height:h,mask}=view,seen=new Set(pixels),out=pixels.slice()
  for(let t=0;t<out.length;t++){
    const i=out[t],x=i%w
    for(const k of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(k>=0&&k<w*h&&!mask[k]&&!seen.has(k)&&strange(k)){seen.add(k);out.push(k)}
    if(out.length>8*pixels.length)return pixels
  }
  return out
}

const errors=solved=>solved.map(s=>s?.error??0)
const fill=(views,c)=>views.map((v,i)=>{
  if(i!==c.index)return v
  const mask=v.mask.slice()
  for(const j of c.pixels)mask[j]=1
  return {...v,mask}
})

// 기체 끝부분이 지워진 사진은 카메라 위치가 틀어진다. AI에게 다시 물어도 흐릿한 끝은 알아보지 못하므로,
// 채웠을 때 카메라 오차가 뚜렷하게 줄어드는 덩어리만 인정한다. 진짜 틈을 채우면 오차가 줄지 않는다.
function realign(views,solved,candidates,{exclude,progress,align}){
  const before=errors(solved),peak=Math.max(...before),worst=before.indexOf(peak)
  const doubts=candidates.filter(c=>c.index===worst).slice(0,5)
  if(!doubts.length||peak<=.0022*views[worst].height)return null
  // 짧은 정렬로 가장 잘 맞는 하나를 고르고, 그것만 끝까지 정렬해 확인한다.
  const small=views.map(scaled)
  let best
  for(const [i,c] of doubts.entries()){
    const whole={...c,pixels:spread(views[worst],c)}
    const trial=small.slice()
    trial[worst]=scaled(fill(views,whole)[worst])
    const score=Math.hypot(...errors(align(trial,{exclude,rounds:9,quick:true})))
    if(!best||score<best.score)best={whole,score}
    progress?.(.4*(i+1)/doubts.length)
  }
  const next=fill(views,best.whole),cameras=align(next,{exclude}),after=errors(cameras)
  if(after[worst]>=.6*peak||Math.hypot(...after)>=.85*Math.hypot(...before))return null
  return {views:next,solved:cameras,found:best.whole}
}

// ask(view,area)는 그 영역을 다시 판정해 (x,y)의 전경 확률을 주는 함수를 돌려준다.
// 바뀐 것이 없으면 받은 값을 그대로 돌려준다. looks는 다시 묻는 횟수의 한도다.
export async function recall(views,solved,{ask,exclude=-1,progress,align=orbit,looks=8}={}){
  const recovered=[],note=c=>recovered.push({slot:c.index+1,pixels:c.pixels.length})
  let candidates=missing(views,solved)
  const better=realign(views,solved,candidates,{exclude,progress,align})
  if(better){
    ;({views,solved}=better)
    note(better.found)
    // 카메라가 바로 서면 다른 후보의 자리도 달라진다.
    candidates=missing(views,solved)
  }
  const waiting=new Set(candidates),total=looks
  for(const lead of candidates){
    if(!waiting.has(lead))continue
    if(!ask||looks<=0)break
    const view=views[lead.index],area=closeUp(view,lead),{x,y,width:size}=area
    // 한 번 확대해 본 자리에 함께 들어온 덩어리는 같이 판정한다.
    let left=[...waiting].filter(c=>c===lead||c.index===lead.index&&c.pixels.every(i=>{
      const a=(i%view.width-x)/size,b=((i/view.width|0)-y)/size
      return a>.1&&a<.9&&b>.1&&b<.9
    }))
    // 화면 가장자리에서 본 덩어리는 틀리기 쉬우므로 거절만큼은 가운데 놓고 볼 때까지 미룬다.
    waiting.delete(lead)
    // 다른 사진과 색이 이미 기체라고 하므로 한 번만 묻는다. 두 로봇의 진짜 틈과 그림자는 .45 이하,
    // 지워진 장갑은 .90 이상이었다.
    looks--
    const at=await ask(view,area)
    left=left.filter(({pixels})=>{
      const p=pixels.map(i=>at(i%view.width+.5,(i/view.width|0)+.5)).sort((a,b)=>a-b)
      return p[p.length>>1]>.7
    })
    progress?.(.5+.5*(1-looks/total))
    // 몸 안쪽의 구멍은 카메라를 거의 움직이지 않으므로 다시 정렬하지 않는다.
    for(const c of left){waiting.delete(c);views=fill(views,c);note(c)}
  }
  return {views,solved,recovered}
}
