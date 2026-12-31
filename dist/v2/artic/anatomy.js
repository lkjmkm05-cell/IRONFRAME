// 실제 프라모델처럼 등 장비가 팔보다 넓거나 어깨 장갑이 머리만큼 높은 기체의 관절을 찾는다.
// 등 장비를 깊이로 먼저 떼고, 높이별 단면에서 팔과 다리의 빈틈을 따라간다.
// 빈틈이 보이지 않는 곳은 신장 비례로 정한다. 관절 검토 화면에서 고칠 수 있으므로 중단하지 않는다.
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

export function anatomy(packed,sections){
  if(!lowerBound(packed))throw Error('기체 형상을 읽지 못했습니다. 다시 촬영하세요.')
  const p=packed.subarray(0,packed.length/24*9),count=160
  const first=sections(p,count),{height:tall}=first
  // 다리는 등 장비의 영향을 받지 않는다. 아래에서부터 좌우로 갈라진 구간을 따라간다.
  const lower=first.rows.slice(0,Math.floor(count*.62)).filter(r=>r.all)
  const axis=median(lower.slice(0,Math.floor(count*.3)).map(r=>r.all.x))
  const parted=r=>r.spans.length>1&&r.spans.some(s=>s.right<axis+.03*tall)&&r.spans.some(s=>s.left>axis-.03*tall)&&
    !r.spans.some(s=>s.left<axis-.02*tall&&s.right>axis+.02*tall)
  let legs=longest(lower,parted)
  const apart=legs.length>=count*.12
  if(!apart)legs=lower.slice(0,Math.floor(count*.42))
  const crotch=legs.at(-1)?.y
  const thigh=legs.slice(-Math.ceil(legs.length*.3))
  // 날개 끝이 허벅지 높이까지 내려올 수 있다. 축에 가까운 다리 단면만 넓은 구간에서 본다.
  const back=median(legs.slice(-Math.ceil(legs.length*.6)).map(r=>Math.min(...sides.map(s=>{
    const sign=s==='R'?-1:1,list=r.spans.filter(b=>sign*(b.x-axis)>0)
    return list.length?list.reduce((a,b)=>Math.abs(a.x-axis)<Math.abs(b.x-axis)?a:b).back:r.all.back
  }))))
  const rearZ=rearPlane(p,{height:tall,crotch,back})
  const rear=rearZ===null?null:{z:rearZ,y:crotch-.06*tall,low:crotch-.22*tall,deep:rearZ-.02*tall}
  let body=p
  if(rear){
    const kept=[]
    for(let f=0;f<p.length;f+=9)if(!behind(rear,center(p,f,1),center(p,f,2)))for(let k=0;k<9;k++)kept.push(p[f+k])
    body=Float32Array.from(kept)
  }
  const {rows,height,floor,step}=sections(body,count)
  const top=floor+height,at=y=>clamp(Math.floor((y-floor)/step),0,count-1)
  const middle=median(rows.slice(at(crotch),at(crotch+.35*(top-crotch))).filter(r=>r.all).map(r=>r.all.x))
  const above=rows.slice(at(crotch)-4)
  function split(r){
    if(r.spans.length<3)return null
    const core=r.spans.filter(s=>s.right>middle-.045*height&&s.left<middle+.045*height)
    if(!core.length)return null
    const left=Math.min(...core.map(s=>s.left)),right=Math.max(...core.map(s=>s.right))
    const R=r.spans.filter(s=>s.right<left),L=r.spans.filter(s=>s.left>right)
    if(!R.length||!L.length)return null
    const a=R.at(-1),b=L[0]
    return {gap:[mid(a.right,left),mid(right,b.left)],core:{left,right},R:{left:R[0].left,right:a.right,back:Math.min(...R.map(s=>s.back)),front:Math.max(...R.map(s=>s.front))},
      L:{left:b.left,right:L.at(-1).right,back:Math.min(...L.map(s=>s.back)),front:Math.max(...L.map(s=>s.front))}}
  }
  for(const r of above)r.split=split(r)
  const arms=longest(above,r=>r.split).filter(r=>r.split)
  const found=arms.length>=8
  if(!found&&!apart)throw Error('팔과 다리를 구분하지 못했습니다. 팔과 다리를 벌리고 촬영하세요.')
  const low=found?arms[0].y:crotch+.02*height,high=found?arms.at(-1).y:crotch+.62*(top-crotch)
  const half=median(rows.slice(at(crotch),at(high)).filter(r=>r.all).map(r=>r.all.w))/2
  const armWidth=found?median(arms.map(r=>mid(r.split.R.right-r.split.R.left,r.split.L.right-r.split.L.left))):.55*half
  const shoulderY=Math.min(high+.55*armWidth,top-.12*height)
  const waistRow=found?arms.reduce((a,b)=>b.split.core.right-b.split.core.left<a.split.core.right-a.split.core.left?b:a):rows[at(crotch+.4*(shoulderY-crotch))]
  const waistY=clamp(waistRow.y,crotch+.2*(shoulderY-crotch),crotch+.75*(shoulderY-crotch))
  // 어깨 장갑이 머리 높이까지 솟을 수 있어 가운데 기둥만 머리로 본다.
  const neckY=Math.max(shoulderY,Math.min(top-.11*height,shoulderY+.03*height))
  const headRow=rows[at(mid(neckY,top))].lines.filter(l=>Math.abs(mid(l.left,l.right)-middle)<.07*height)
  const depth=r=>r.all?mid(r.all.back,r.all.front):mid(back,back+.18*height)
  const bodyZ=median(rows.slice(at(crotch),at(high)).filter(r=>r.all).map(depth))
  const headZ=headRow.length?mid(Math.min(...headRow.map(l=>l.back)),Math.max(...headRow.map(l=>l.front))):bodyZ
  const legWidth=median(thigh.map(r=>mid(r.spans[0].w,r.spans.at(-1).w)))
  const hipY=Math.min(crotch+.5*legWidth,mid(crotch,waistY)),ankleY=floor+.08*height,kneeY=hipY+.45*(ankleY-hipY)
  // 신발 한가운데가 아니라 발목의 가장 가는 단면에서 자른다. 뚜렷하게 가늘지 않으면 비례값을 쓴다.
  function cuff(s){
    const sign=s==='R'?-1:1,list=[]
    for(let k=at(floor+.05*height);k<=at(floor+.2*height);k++){
      const b=rows[k].spans.filter(b=>sign*(b.x-axis)>0)
      if(b.length)list.push({y:rows[k].y,size:b.reduce((n,c)=>n+c.w,0)})
    }
    if(list.length<9)return ankleY
    const size=i=>(list[i-1].size+list[i].size+list[i+1].size)/3
    let best=-1
    for(let i=3;i<list.length-3;i++)if(best<0||size(i)<size(best))best=i
    const wide=part=>Math.max(...part.map(r=>r.size))
    return size(best)<.92*Math.min(wide(list.slice(0,best)),wide(list.slice(best+1)))?list[best].y:ankleY
  }
  const pins={root:[middle,hipY,bodyZ],chest:[middle,waistY,bodyZ],head:[middle,neckY,headZ],
    pack:[middle,shoulderY,rear?rear.z:back]}
  const covers={},cuts={},soles={},gaps=rows.map(r=>r.split?.gap??null)
  const defaultGap=found?arms.at(-1).split.gap:[middle-.62*half,middle+.62*half]
  for(const s of sides){
    const sign=s==='R'?-1:1,j=s==='R'?0:1
    const leg=y=>{const r=rows[at(y)],list=r.spans.filter(b=>sign*(b.x-axis)>0);return list.length?list.reduce((a,b)=>a.area>b.area?a:b):
      {x:axis+sign*.5*legWidth,z:bodyZ,w:legWidth,d:legWidth}}
    const hip=leg(crotch-2*step),knee=leg(kneeY),cut=cuff(s),ankle=leg(cut)
    pins['thigh'+s]=[hip.x,hipY,hip.z]
    pins['shin'+s]=[knee.x,kneeY,knee.z]
    pins['foot'+s]=[ankle.x,cut,ankle.z]
    pins['skirt'+s]=[hip.x,mid(hipY,waistY),hip.z+hip.d/2]
    covers['thigh'+s]=[hip.w*.4,hip.w*.4,hip.d*.32]
    covers['foot'+s]=[ankle.w*.36,ankle.w*.3,ankle.d*.3]
    // 팔은 어깨에서 손끝까지의 길이로 팔꿈치와 손목을 나눈다.
    const reach=shoulderY-low,elbowY=shoulderY-.43*reach,wristY=low+.22*reach
    const arm=y=>{const r=found?arms.reduce((a,b)=>Math.abs(b.y-y)<Math.abs(a.y-y)?b:a).split[s]:null
      return r?{x:mid(r.left,r.right),z:mid(r.back,r.front),w:r.right-r.left,d:r.front-r.back}:{x:middle+sign*(half-armWidth/2),z:bodyZ,w:armWidth,d:armWidth}}
    const a=arm(high),e=arm(elbowY),w=arm(wristY)
    pins['arm'+s]=[a.x,shoulderY,a.z]
    pins['fore'+s]=[e.x,elbowY,e.z]
    pins['hand'+s]=[w.x,wristY,w.z]
    covers['arm'+s]=[a.w*.38,a.w*.38,a.d*.32]
    covers['fore'+s]=[e.w*.34,e.w*.34,e.d*.3]
    covers['hand'+s]=[w.w*.34,w.w*.3,w.d*.3]
    pins['wing'+s]=[middle+sign*.14*height,shoulderY,rear?rear.z:back]
    cuts[s]={inner:defaultGap[j],edge:defaultGap[j],end:low-1.6*step,start:high,legWidth,skirt:Infinity,legTop:crotch,armWidth:a.w,armBack:-Infinity}
    soles[s]=floor
  }
  const keys=[...Object.keys(pins),'guardR','guardL']
  const stride=Math.max(.05,(hipY-ankleY)*.7/height)
  const dividers=Array(count).fill(null)
  return {rig:{pins,keys,soles,covers,ground:floor,height,stride,cuts,dividers,
    anatomy:{gaps,defaultGap,rear,axis,headHalf:.085*height,packHalf:.1*height}},found}
}

// 관절점을 옮기면 같은 규칙으로 다시 나눈다. 날개와 백팩은 가슴을 따라 움직인다.
export function region(rig,x,y,z){
  const {pins:p,cuts,ground,height,anatomy:a}=rig
  if(a.rear&&behind(a.rear,y,z)){
    const dx=x-p.root[0]
    return Math.abs(dx)<a.packHalf?'pack':dx<0?'wingR':'wingL'
  }
  const s=x<p.root[0]?'R':'L',sign=s==='R'?-1:1,j=s==='R'?0:1
  const level=clamp(Math.floor((y-ground)*a.gaps.length/height),0,a.gaps.length-1)
  const gap=a.gaps[level]??a.gaps[level+1]??a.gaps[level-1]??a.gaps[level+2]??a.gaps[level-2]??a.defaultGap
  if(y>=cuts[s].end&&sign*(x-gap[j])>0){
    if(y<p['hand'+s][1])return 'hand'+s
    if(y<p['fore'+s][1])return 'fore'+s
    const shoulder=p['arm'+s][1],elbow=p['fore'+s][1]
    return y>shoulder-.22*(shoulder-elbow)?'guard'+s:'arm'+s
  }
  if(y>p.head[1]&&Math.abs(x-p.head[0])<a.headHalf)return 'head'
  if(y>=p.chest[1])return 'chest'
  const legSide=x<a.axis?'R':'L'
  if(y>cuts[legSide].legTop)return 'root'
  if(y>p['shin'+legSide][1])return 'thigh'+legSide
  if(y>p['foot'+legSide][1])return 'shin'+legSide
  return 'foot'+legSide
}
