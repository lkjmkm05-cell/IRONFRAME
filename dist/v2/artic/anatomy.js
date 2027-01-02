// 실제 프라모델처럼 등 장비가 팔보다 넓거나 어깨 장갑이 머리만큼 높은 기체의 관절을 찾는다.
// 등 장비를 깊이로 먼저 떼고, 높이별 단면에서 팔과 다리의 빈틈을 따라간다.
// 빈틈이 보이지 않는 곳은 신장 비례로 정한다. 관절 검토 화면에서 고칠 수 있으므로 중단하지 않는다.
import {legTracks} from './tracks.js'
import {followArm} from './obstructed.js'
import {skirted,rounded,waistline,crest} from './shape.js'
const sides=['R','L'],mid=(a,b)=>(a+b)/2
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1]
const center=(p,f,k)=>(p[f+k]+p[f+3+k]+p[f+6+k])/3

function longest(rows,ok){
  let best=[],run=[],miss=0
  for(const row of rows){
    if(ok(row)){run.push(row);miss=0}
    else if(++miss>2)run=[]
    if(run.length>best.length)best=run.slice()
  }
  return best
}

const lowerBound=packed=>{
  let low=Infinity,high=-Infinity
  for(let i=1;i<packed.length/24*9;i+=3){low=Math.min(low,packed[i]);high=Math.max(high,packed[i])}
  return high>low
}

// 몸통과 등 장비 사이에서 면이 가장 적은 깊이를 고른다.
export function rearPlane(p,{height,crotch,back}){
  const step=.008*height,low=back-.1*height,bins=new Array(16).fill(0)
  let behind=0,total=0
  for(let f=0;f<p.length;f+=9){
    if(center(p,f,1)<crotch)continue
    const z=center(p,f,2),i=Math.floor((z-low)/step)
    total++
    if(z<back-.03*height)behind++
    if(i>=0&&i<bins.length)bins[i]++
  }
  if(behind<.06*total)return null
  let best=0,score=Infinity
  for(let i=1;i<bins.length-1;i++){
    const n=bins[i-1]+2*bins[i]+bins[i+1]
    if(n<score){score=n;best=i}
  }
  return low+(best+.5)*step
}

// 허벅지 높이에서는 다리 뒷면을 잘라내지 않도록 더 뒤쪽만 날개로 본다. 그 아래는 다리와 발이다.
const behind=(rear,y,z)=>y>rear.y?z<rear.z:y>rear.low&&z<rear.deep

// 신발보다 좁아진 뒤 폭이 유지되는 정강이도 포함한다. 계속 가늘어지는 원뿔은 제외한다.
export function cuffHeight(list,fallback){
  if(list.length<9)return fallback
  const size=i=>(list[i-1].size+list[i].size+list[i+1].size)/3
  let best=3
  for(let i=4;i<list.length-3;i++)if(size(i)<size(best))best=i
  const wide=part=>Math.max(...part.map(r=>r.size))
  const below=wide(list.slice(0,best)),above=wide(list.slice(best+1))
  if(size(best)<.92*Math.min(below,above))return list[best].y
  for(let i=4;i+4<list.length;i++){
    if(size(i)<.87*wide(list.slice(0,i-2))&&size(i+3)>=.98*size(i))return list[i].y
  }
  return fallback
}

// joined면 윤곽에서 찾은 팔을 믿지 않는다.
export function anatomy(packed,sections,joined){
  if(!lowerBound(packed))throw Error('기체 형상을 읽지 못했습니다. 다시 촬영하세요.')
  const p=packed.subarray(0,packed.length/24*9),count=160
  const first=sections(p,count),{height:tall}=first
  // 다리는 등 장비의 영향을 받지 않는다. 아래에서부터 좌우로 갈라진 구간을 따라간다.
  const lower=first.rows.slice(0,Math.floor(count*.62)).filter(r=>r.all)
  const axis=median(lower.slice(0,Math.floor(count*.3)).map(r=>r.all.x))
  const parted=r=>r.spans.length>1&&r.spans.some(s=>s.right<axis+.03*tall)&&r.spans.some(s=>s.left>axis-.03*tall)&&
    !r.spans.some(s=>s.left<axis-.02*tall&&s.right>axis+.02*tall)
  let legs=longest(lower,parted)
  // 스커트 기체에서 좌우로 나란히 올라가는 것은 다리가 아니라 팔이다.
  const skirt=skirted(first.rows,{axis,height:tall}),tracks=skirt?[]:legTracks(lower,axis,first.step)
  if(tracks.length>=count*.12&&tracks.at(-1).row.y>(legs.at(-1)?.y??-Infinity)+2*first.step)
    legs=tracks.map(t=>t.row)
  const apart=!skirt&&legs.length>=count*.12
  if(!apart)legs=lower.slice(0,Math.floor(count*.42))
  const slim=skirt?waistline(first.rows,{axis,height:tall}):null
  // 다리가 없으면 잘록한 곳 바로 아래부터가 스커트다.
  const crotch=slim?slim.y-.06*tall:legs.at(-1)?.y
  // 두 다리 사이에 꼬리가 따로 내려오면 셋이 모두 갈라진 높이에서 다리를 나눈다. 붙은 채로 자르면 꼬리가 다리를 따라 찢어진다.
  const tails=tracks.filter(t=>t.row.spans.some(b=>b.left<axis&&b.right>axis&&b.left>t.R.right&&b.right<t.L.left))
  const legTop=tails.length>.6*tracks.length&&tails.length>8?Math.min(crotch,tails.at(-1).row.y):crotch
  const thigh=legs.slice(-Math.ceil(legs.length*.3))
  // 날개 끝이 허벅지 높이까지 내려올 수 있다. 축에 가까운 다리 단면만 넓은 구간에서 본다.
  const back=slim?slim.back:median(legs.slice(-Math.ceil(legs.length*.6)).map(r=>Math.min(...sides.map(s=>{
    const sign=s==='R'?-1:1,list=r.spans.filter(b=>sign*(b.x-axis)>0)
    return list.length?list.reduce((a,b)=>Math.abs(a.x-axis)<Math.abs(b.x-axis)?a:b).back:r.all.back
  }))))
  // 공 모양 몸은 몸통과 머리가 한 덩어리다. 등의 둥근 면은 등짐이 아니다.
  const ball=rounded(first.rows,{axis,height:tall})
  const rearZ=ball?null:rearPlane(p,{height:tall,crotch,back})
  const rear=rearZ===null?null:{z:rearZ,y:crotch-(slim?0:.06*tall),low:crotch-(slim?0:.22*tall),deep:rearZ-.02*tall}
  let body=p
  if(rear){
    const kept=[]
    for(let f=0;f<p.length;f+=9)if(!behind(rear,center(p,f,1),center(p,f,2)))for(let k=0;k<9;k++)kept.push(p[f+k])
    body=Float32Array.from(kept)
  }
  const {rows,height,floor,step}=sections(body,count)
  const top=floor+height,at=y=>clamp(Math.floor((y-floor)/step),0,count-1)
  const middle=median(rows.slice(at(crotch),at(crotch+.35*(top-crotch))).filter(r=>r.all).map(r=>r.all.x))
  // 스커트는 가운데 한 덩어리라서 양옆의 팔을 손끝까지 바로 따라갈 수 있다.
  const above=rows.slice(skirt?at(floor+.04*height):at(crotch)-4)
  const onLeg=(k,s,b)=>{
    const t=tracks.find(t=>t.row.i===k)?.[s],cover=(a,c,p,q)=>Math.min(a[q],c[q])-Math.max(a[p],c[p])
    return t&&cover(t,b,'left','right')>.6*Math.min(t.w,b.right-b.left)&&cover(t,b,'back','front')>.6*Math.min(t.d,b.front-b.back)
  }
  function split(r){
    if(r.spans.length<3)return null
    // 긴 팔은 가랑이보다 아래까지 다리와 나란히 내려온다. 그 높이에서는 다리도 가운데 쪽이다.
    const core=r.spans.filter(s=>s.right>middle-.045*height&&s.left<middle+.045*height||sides.some(k=>onLeg(r.i,k,s)))
    if(!core.length)return null
    const left=Math.min(...core.map(s=>s.left)),right=Math.max(...core.map(s=>s.right))
    const R=r.spans.filter(s=>s.right<left),L=r.spans.filter(s=>s.left>right)
    if(!R.length||!L.length)return null
    const a=R.at(-1),b=L[0]
    return {gap:[mid(a.right,left),mid(right,b.left)],core:{left,right},R:{left:R[0].left,right:a.right,back:Math.min(...R.map(s=>s.back)),front:Math.max(...R.map(s=>s.front))},
      L:{left:b.left,right:L.at(-1).right,back:Math.min(...L.map(s=>s.back)),front:Math.max(...L.map(s=>s.front))}}
  }
  for(const r of above)r.split=split(r)
  // 팔꿈치가 몸에 닿은 높이 위에서 틈이 다시 열리면 같은 팔로 잇는다.
  // 아래로는 잇지 않는다. 팔 아래의 막힌 곳은 등짐일 수 있어 followArm이 따로 살핀다.
  const arms=joined?[]:longest(above,r=>r.split).filter(r=>r.split)
  for(let i=above.indexOf(arms.at(-1))+1,miss=0;arms.length&&i<above.length&&miss<=.04*count;i++){
    if(above[i].split){arms.push(above[i]);miss=0}else miss++
  }
  const found=arms.length>=8
  if(!found&&!apart&&!skirt)throw Error('팔과 다리를 구분하지 못했습니다. 팔과 다리를 벌리고 촬영하세요.')
  const low=found?arms[0].y:crotch+.02*height,high=found?arms.at(-1).y:crotch+.62*(top-crotch)
  const half=median(rows.slice(at(crotch),at(high)).filter(r=>r.all).map(r=>r.all.w))/2
  // 골반 아래에도 손끝이 따로 보이면 같은 팔을 아래로 연장한다.
  // 가장 바깥 다리까지 팔로 따라가지 않도록 이전 줄의 팔과 실제로 겹쳐야 한다.
  const ends={}
  if(found)for(const s of sides){
    let last=arms[0].split[s],end=low
    for(let k=arms[0].i-1;k>=0;k--){
      const span=rows[k].spans.find(b=>Math.min(last.right,b.right)>Math.max(last.left,b.left)&&
        Math.min(last.front,b.front)>Math.max(last.back,b.back)&&
        (s==='R'?b.right<arms[0].split.core.left:b.left>arms[0].split.core.right))
      if(!span||onLeg(k,s,span))break
      last=span;end=rows[k].y
    }
    ends[s]=end
  }
  const hidden={}
  if(found)for(const s of sides){
    if(ball||skirt&&!rear)continue // 팔을 가릴 등짐이 없다.
    hidden[s]=followArm({rows,arms,side:s,height,step,onLeg})
    // 손끝에서 다른 것으로 건너뛴 곳을 찾았으면 그 위가 손끝이다. 좌우 폭만 본 끝은 날개까지 내려가 있을 수 있다.
    if(hidden[s])ends[s]=hidden[s].sure?hidden[s].end:Math.min(ends[s],hidden[s].end)
  }
  const armWidth=found?median(arms.map(r=>mid(r.split.R.right-r.split.R.left,r.split.L.right-r.split.L.left))):.55*half
  const shoulderY=Math.min(high+.55*armWidth,top-.12*height)
  const waistRow=found?arms.reduce((a,b)=>b.split.core.right-b.split.core.left<a.split.core.right-a.split.core.left?b:a):rows[at(crotch+.4*(shoulderY-crotch))]
  const waistY=clamp(waistRow.y,crotch+.2*(shoulderY-crotch),crotch+.75*(shoulderY-crotch))
  // 어깨 장갑이 머리 높이까지 솟을 수 있어 가운데 기둥만 머리로 본다.
  let neckY=Math.max(shoulderY,Math.min(top-.11*height,shoulderY+.03*height))
  const throat=rows.slice(at(shoulderY),at(top-.08*height)).map(r=>({y:r.y,b:r.spans.find(b=>b.left<middle&&b.right>middle)})).filter(r=>r.b)
  const narrow=throat.reduce((a,r)=>!a||r.b.area<a.b.area?r:a,null)
  const collar=narrow&&throat.filter(r=>r.b.area<=1.12*narrow.b.area&&Math.abs(r.y-narrow.y)<.05*height)
  if(collar?.length&&throat.some(r=>r.y>narrow.y&&r.b.area>1.4*narrow.b.area))
    neckY=median(collar.map(r=>r.y))
  // 공 모양 몸은 뚜껑과 얼굴 사이의 가장 좁은 홈 조금 아래부터 머리다. 귀처럼 옆으로 나온 것도 머리에 붙인다.
  const groove=ball&&rows.slice(at(shoulderY+.05*height),at(top-.1*height)).filter(r=>r.all).reduce((a,r)=>!a||r.all.w<a.all.w?r:a,null)
  if(groove)neckY=Math.max(shoulderY+.02*height,groove.y-.04*height)
  // 넓은 돔 머리는 어깨 위의 가운데 덩어리 전체가 머리다. 어깨 장갑이 섞인 높이와 비뚤어진 덩어리는 재지 않는다.
  const dome=rows.slice(at(neckY+.015*height),at(top-.02*height)).map(r=>r.spans.length===1&&r.spans[0]).filter(Boolean)
    .map(b=>({half:b.w/2,off:Math.abs(b.x-middle)})).sort((a,b)=>a.half-b.half)
  const broad=dome.length>=.07*count?dome[dome.length*.95|0]:null
  const headHalf=groove?height:broad&&broad.half<.24*height&&broad.off<.15*broad.half?Math.max(.085*height,broad.half+.01*height):.085*height
  const peak=skirt&&found&&!groove?crest(rows,{arms,middle,neck:neckY,height}):null
  const headRow=rows[at(mid(neckY,top))].lines.filter(l=>Math.abs(mid(l.left,l.right)-middle)<.07*height)
  const depth=r=>r.all?mid(r.all.back,r.all.front):mid(back,back+.18*height)
  const bodyZ=median(rows.slice(at(crotch),at(high)).filter(r=>r.all).map(depth))
  const headZ=headRow.length&&!groove?mid(Math.min(...headRow.map(l=>l.back)),Math.max(...headRow.map(l=>l.front))):bodyZ
  const legWidth=median(thigh.map(r=>mid(r.spans[0].w,r.spans.at(-1).w)))
  const hipY=Math.min(crotch+.1*legWidth,mid(crotch,waistY)),ankleY=floor+.08*height,kneeY=hipY+.45*(ankleY-hipY)
  // 신발 한가운데가 아니라 발목의 가장 가는 단면에서 자른다. 뚜렷하게 가늘지 않으면 비례값을 쓴다.
  function cuff(s){
    const sign=s==='R'?-1:1,list=[]
    for(let k=at(floor+.05*height);k<=at(floor+Math.min(.2*height,.43*(hipY-floor)));k++){
      // 바닥까지 내려온 손은 발목의 굵기에 넣지 않는다.
      const t=tracks.find(t=>t.row.i===k)?.[s]
      const b=rows[k].spans.filter(b=>sign*(b.x-axis)>0&&!(t&&ends[s]<rows[k].y&&Math.abs(b.x-t.x)>1.2*t.w))
      if(b.length)list.push({y:rows[k].y,size:b.reduce((n,c)=>n+c.w,0)})
    }
    return cuffHeight(list,ankleY)
  }
  const pins={root:[middle,hipY,bodyZ],chest:[middle,waistY,bodyZ],head:[middle,neckY,headZ],
    pack:[middle,shoulderY,rear?rear.z:back]}
  const covers={},cuts={},soles={},kneeDepth={},gaps=rows.map(r=>r.split?.gap??null)
  const defaultGap=found?arms.at(-1).split.gap:[middle-.62*half,middle+.62*half]
  // 팔과 몸 사이로 확인된 구간 밖의 틈은 뿔이나 손가락일 수 있다.
  // 몇 줄만 튀는 값은 양옆 단면의 중앙값으로 거르고 위쪽은 마지막 틈을 연장한다.
  for(const row of rows){
    const i=row.i
    const near=arms.filter(r=>Math.abs(r.i-i)<=5)
    gaps[i]=!found||row.y>high?defaultGap:near.length?
      [0,1].map(j=>median(near.map(r=>r.split.gap[j]))):arms[0].split.gap.slice()
    if(row.y<low)sides.forEach((s,j)=>{
      const track=hidden[s]?.track
      if(track)gaps[i][j]=(track[i]??track.find(Boolean)).gap
    })
  }
  for(const s of sides){
    const sign=s==='R'?-1:1,j=s==='R'?0:1
    const leg=y=>{
      const t=tracks.find(t=>Math.abs(t.row.y-y)<=first.step*.51)
      if(t)return t[s]
      const r=rows[at(y)],list=r.spans.filter(b=>sign*(b.x-axis)>0);return list.length?list.reduce((a,b)=>a.area>b.area?a:b):
      {x:axis+sign*.5*legWidth,z:bodyZ,w:legWidth,d:legWidth}}
    const hip=leg(crotch-2*step),knee=leg(kneeY),cut=cuff(s),ankle=leg(cut)
    pins['thigh'+s]=[hip.x,hipY,hip.z]
    kneeDepth[s]=knee.d
    pins['shin'+s]=[knee.x,kneeY,knee.z]
    pins['foot'+s]=[ankle.x,cut,ankle.z]
    pins['skirt'+s]=[hip.x,mid(hipY,waistY),hip.z+hip.d/2]
    covers['thigh'+s]=[hip.w*.4,hip.w*.4,hip.d*.32]
    covers['foot'+s]=[ankle.w*.36,ankle.w*.3,ankle.d*.3]
    // 팔은 어깨에서 손끝까지의 길이로 팔꿈치와 손목을 나눈다.
    const end=ends[s]??low,reach=shoulderY-end,elbowY=shoulderY-.43*reach,wristY=end+.22*reach
    const arm=y=>{const t=hidden[s]?.track[at(y)];if(t)return t
      const r=found?arms.reduce((a,b)=>Math.abs(b.y-y)<Math.abs(a.y-y)?b:a).split[s]:null
      return r?{x:mid(r.left,r.right),z:mid(r.back,r.front),w:r.right-r.left,d:r.front-r.back}:{x:middle+sign*(half-armWidth/2),z:bodyZ,w:armWidth,d:armWidth}}
    const a=arm(high),e=arm(elbowY),w=arm(wristY)
    // 팔이 바깥으로 기울면 견갑 바깥의 중심보다 몸통 쪽 경첩에 가깝다.
    const slope=sign*(w.x-a.x)
    const jointEdge=found?arms.at(-1).split.core[s==='R'?'left':'right']:a.x
    const inset=slope>step?Math.min(Math.abs(a.x-jointEdge),a.w):0
    pins['arm'+s]=[a.x-sign*inset,shoulderY,a.z]
    pins['fore'+s]=[e.x,elbowY,e.z]
    pins['hand'+s]=[w.x,wristY,w.z]
    covers['arm'+s]=[a.w*.38,a.w*.38,a.d*.32]
    covers['fore'+s]=[e.w*.34,e.w*.34,e.d*.3]
    covers['hand'+s]=[w.w*.34,w.w*.3,w.d*.3]
    pins['wing'+s]=[middle+sign*.14*height,shoulderY,rear?rear.z:back]
    cuts[s]={inner:defaultGap[j],edge:defaultGap[j],end:end-1.6*step,start:high,legWidth,skirt:Infinity,legTop,armWidth:a.w,armBack:-Infinity}
    soles[s]=floor
  }
  // 다리가 없어도 동작 계산은 두 다리를 쓴다. 보이지 않는 다리를 스커트 안에 세우고, 모양은 모두 골반에 붙인다.
  if(skirt)for(const s of sides){
    const x=middle+(s==='R'?-.09:.09)*height
    pins['thigh'+s]=[x,hipY,bodyZ]
    pins['shin'+s]=[x,kneeY,bodyZ+.02*height]
    pins['foot'+s]=[x,ankleY,bodyZ]
    pins['skirt'+s]=[x,mid(hipY,waistY),bodyZ]
    kneeDepth[s]=.1*height
  }
  const keys=[...Object.keys(pins),'guardR','guardL']
  const stride=Math.max(.05,(hipY-Math.max(pins.footL[1],pins.footR[1]))*.7/height)
  const dividers=Array(count).fill(null)
  return {rig:{pins,keys,soles,covers,ground:floor,height,stride,cuts,dividers,
    anatomy:{joinedArms:!found,armTop:groove?groove.y:peak?.top,gaps,defaultGap,armRear:{R:hidden.R?.rear??null,L:hidden.L?.rear??null},rear,axis,headHalf:peak?.half??headHalf,packHalf:.1*height,...skirt&&{skirt},...ball&&{round:true},...peak&&{crest:peak.top}}},found,kneeDepth}
}
