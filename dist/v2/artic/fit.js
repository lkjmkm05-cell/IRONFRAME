// Rest frame: upright, arms down and separated at the waist, +Z forward.
// Work entirely from the silhouettes of horizontal triangle intersections.
// Neither an appearance model nor a landmark table is used.
import {anatomy} from './anatomy.js'
import {attach} from './measured.js'
import {classifier} from './divisions.js'
import {hanging} from './hanging.js'
import {stray} from './stray.js'
const mid=(a,b)=>(a+b)/2
const avg=a=>a.reduce((s,v)=>s+v,0)/a.length
const median=a=>a.slice().sort((a,b)=>a-b)[a.length>>1]
const choose=(items,score)=>items.reduce((a,b)=>score(a)>score(b)?a:b)
const sides=['R','L']
const bad=()=>{throw Error('양팔과 다리의 분리 구간이 부족합니다. 팔을 몸통에서 띄우고 양발이 모두 보이게 촬영하세요.')}
function box(lines){
  if(!lines.length)return null
  let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity
  for(const l of lines){
    left=Math.min(left,l.left);right=Math.max(right,l.right)
    front=Math.max(front,l.front);back=Math.min(back,l.back)
  }
  const w=right-left,d=front-back
  return {left,right,back,front,w,d,x:mid(left,right),z:mid(front,back),area:w*d}
}
function sections(p,n){
  let floor=Infinity,top=-Infinity
  for(let j=1;j<p.length;j+=3){
    floor=Math.min(floor,p[j]);top=Math.max(top,p[j])
  }
  if(!(top>floor))bad()
  const height=top-floor,step=height/n
  const rows=Array.from({length:n},(_,i)=>({i,y:floor+(i+.5)*step,lines:[]}))
  for(let i=0;i<p.length;i+=9){
    const ymin=Math.min(p[i+1],p[i+4],p[i+7]),ymax=Math.max(p[i+1],p[i+4],p[i+7])
    for(let k=Math.max(0,Math.floor((ymin-floor)/step));k<n&&rows[k].y<ymax;k++){
      const {y,lines}=rows[k]
      if(y<ymin)continue
      let x,z
      for(let j=0;j<9;j+=3){
        const a=i+j,b=i+(j+3)%9
        if((p[a+1]>y)===(p[b+1]>y))continue
        const f=(y-p[a+1])/(p[b+1]-p[a+1]),u=p[a]+(p[b]-p[a])*f,v=p[a+2]+(p[b+2]-p[a+2])*f
        if(x===undefined){x=u;z=v;continue}
        lines.push({left:Math.min(x,u),right:Math.max(x,u),back:Math.min(z,v),front:Math.max(z,v)})
      }
    }
  }
  for(const row of rows){
    const groups=[]
    for(const l of row.lines.sort((a,b)=>a.left-b.left)){
      const last=groups.at(-1)
      if(!last||l.left-last.right>step*1.35)groups.push(l)
      else groups[groups.length-1]=box([last,l])
    }
    row.spans=groups.map(l=>box([l])).filter(b=>b.w>step)
    row.all=box(row.spans)
  }
  return {rows,height,step,floor}
}
// 등 장비를 뺀 몸과 팔다리의 단면. 관절을 정한 뒤 다시 살필 때 쓴다.
export function bodySections(packed,rig){
  const p=packed.subarray(0,packed.length/24*9),r=rig.anatomy?.rear
  if(!r)return sections(p,160)
  const kept=[]
  for(let f=0;f<p.length;f+=9){
    const y=(p[f+1]+p[f+4]+p[f+7])/3,z=(p[f+2]+p[f+5]+p[f+8])/3
    if(!(y>r.y?z<r.z:y>r.low&&z<r.deep))for(let k=0;k<9;k++)kept.push(p[f+k])
  }
  return sections(Float32Array.from(kept),160)
}
function longest(rows,ok){
  let best=[],run=[]
  for(const row of rows){
    if(!ok(row)){run=[];continue}
    run.push(row)
    if(run.length>best.length)best=run
  }
  return best
}
function turn(rows,metric,margin=1){
  if(rows.length<2*margin+1)bad()
  return choose(rows.slice(margin,-margin),r=>avg(rows.slice(
    rows.indexOf(r)-margin,rows.indexOf(r)+margin+1).map(metric)))
}
function center(b,y){return [b.x,y,b.z]}
// head는 사진에서 잰 머리의 자리(head/mould.js)다. 목이 높게 잡혀도 턱까지 머리로 나눈다.
// arms는 사진에서 잰 양팔의 자리(limb/arms.js)다. 윤곽으로 팔을 나누지 못했거나 손끝이 다를 때만 쓴다.
// known은 팔을 깎기 전 형상에서 이미 정한 관절(limb/outline.js)이다. 깎은 형상에서 다시 찾지 않고 면만 나눈다.
export function fit(packed,head,arms,known){
  if(!packed.length||packed.length%24||!packed.every(Number.isFinite))bad()
  if(known){
    const rig=structuredClone(known)
    return {rig,labels:classify(packed,rig)}
  }
  let plan=anatomy(packed,sections)
  // 등 장비가 없고 세밀한 단면 규칙이 통하는 기체는 기존 계산을 그대로 쓴다.
  const {rear,skirt,round}=plan.rig.anatomy
  if(!rear&&!skirt&&!round)try{
    const simple=fitSections(packed)
    if(balanced(simple.rig))return simple
  }catch{}
  const other=s=>Math.abs(plan.rig.cuts[s].end-arms[s][0].y)>.06*plan.rig.height
  const measured=arms&&(!plan.found||sides.some(other))
  // 어깨 장갑이나 안테나를 팔로 잡았으면 허리와 목도 그 높이에 끌려가므로 처음부터 다시 잰다.
  if(measured&&plan.found)plan=anatomy(packed,sections,true)
  const {rig}=plan
  if(measured)attach(rig,arms,packed)
  if(head){
    // 깎고 남은 가슴 윗면이 머리에 얇게 딸려 가지 않도록 턱보다 조금 위에서 나눈다.
    const pin=rig.pins.head,low=head.chin+.008*rig.height
    if(low>pin[1]&&low<pin[1]+.08*rig.height)pin[1]=low
    const drop=Math.min(.12*rig.height,Math.max(0,pin[1]-low))
    pin[0]=head.x;pin[2]=mid(head.front,head.back)
    rig.anatomy.face={drop,half:.62*head.width,tip:(head.kind==='long'?.25:.62)*head.width,front:head.front-pin[2]+.2*head.width,back:head.back-pin[2]}
  }
  let labels=classify(packed,rig)
  const whole=!rig.anatomy.measured&&oneWing(packed,rig,labels)
  if(whole){rig.anatomy.whole=whole;labels=classify(packed,rig)}
  // 스커트에는 발이 없다. 밑창은 바닥 높이 그대로 둔다.
  if(!rig.anatomy.skirt)for(const s of sides){
    const foot=rig.keys.indexOf('foot'+s)
    let y=Infinity
    for(let i=0;i<labels.length;i++)if(labels[i]===foot)y=Math.min(y,packed[9*i+1],packed[9*i+4],packed[9*i+7])
    if(!Number.isFinite(y))bad()
    rig.soles[s]=y
  }
  // 밑창 높이가 다르면 양발을 맞추는 동안 거의 곧은 다리가 닿지 않을 수 있다.
  // 측정한 무릎 안에서 필요한 만큼만 앞쪽으로 굽혀 여유 길이를 확보한다.
  const delta=Math.abs(rig.soles.L-rig.soles.R)
  for(const s of sides){
    const a=rig.pins['thigh'+s],b=rig.pins['shin'+s],c=rig.pins['foot'+s]
    const reach=Math.hypot(a[0]-c[0],a[1]-c[1]+delta,a[2]-c[2])
    const length=(v,z)=>Math.hypot(v[0]-b[0],v[1]-b[1],v[2]-z)
    let lo=b[2],hi=lo+.32*plan.kneeDepth[s]
    if(length(a,lo)+length(c,lo)>=reach)continue
    for(let i=0;i<16;i++){
      const z=mid(lo,hi)
      if(length(a,z)+length(c,z)<reach)lo=z
      else hi=z
    }
    b[2]=hi
  }
  return {rig,labels}
}
// 단면 규칙은 팔이 허리 장갑이나 허벅지와 섞인 기체에서도 값을 낸다.
// 팔꿈치가 어깨나 손목에 붙었거나 한쪽 팔의 경계만 몸 안쪽에 있으면 잘못 나눈 것이다.
function balanced({pins,cuts,height}){
  const edge=s=>Math.abs(cuts[s].edge-pins.root[0])
  return Math.abs(edge('R')-edge('L'))<.1*height&&sides.every(s=>{
    const upper=pins['arm'+s][1]-pins['fore'+s][1],lower=pins['fore'+s][1]-pins['hand'+s][1]
    return upper>.35*lower&&lower>.25*upper
  })
}
function fitSections(packed){
  const {rows,height,step,floor}=sections(packed.subarray(0,packed.length/24*9),160)
  const axis=median(rows.filter(r=>r.all).map(r=>r.all.x))
  for(const row of rows){
    const a=row.spans
    if(a.length<3)continue
    const core=box(a.slice(1,-1))
    if(core.left>axis||core.right<axis||core.w<Math.min(a[0].w,a.at(-1).w))continue
    row.core=core;row.R=a[0];row.L=a.at(-1)
  }
  const arms=longest(rows,r=>r.core)
  if(arms.length<7)bad()
  const low=arms[0],high=arms.at(-1)
  const waist=turn(arms,r=>-r.core.w)
  const middle=median(arms.map(r=>r.core.x))
  const legs=rows.slice(0,low.i).filter(r=>r.spans.length>=2&&
    r.spans[0].right<middle&&r.spans.at(-1).left>middle)
  if(legs.length<10)bad()
  for(const r of legs){
    r.R=r.spans[0];r.L=r.spans.at(-1)
  }
  const split=legs.at(-1)
  const upper=rows.slice(high.i).filter(r=>r.all)
  if(upper.length<4)bad()
  const crest=turn(upper,r=>r.all.w)
  const neck=upper.find(r=>r.i>crest.i&&r.all.w<crest.all.w-waist.core.w*.55)
  if(!neck)bad()
  const shoulderY=crest.y,bodyDepth=waist.core.z
  const hipY=Math.min(split.y+avg(sides.map(s=>split[s].w))*.65,mid(split.y,waist.y))
  const front=neck.lines.filter(l=>l.front>=bodyDepth&&l.left<middle+waist.core.w/2&&l.right>middle-waist.core.w/2)
  const helmet=box(front)||neck.all
  const pins={
    root:[middle,hipY,bodyDepth],chest:center(waist.core,waist.y),
    head:[helmet.x,neck.y,helmet.z],pack:[middle,shoulderY,high.core.back]
  }
  const covers={},cuts={},soles={}
  let stride=Infinity
  for(const s of sides){
    const sign=s==='R'?-1:1
    const legWidth=median(legs.map(r=>r[s].w))
    // First foot expansion, then a local depth minimum. Look for a knee
    // constriction ABOVE the widest stretch of the calf, not at a set height.
    const toe=turn(legs.slice(0,Math.ceil(legs.length/2)),r=>r[s].d)
    const legAbove=legs.filter(r=>r.i>toe.i)
    const calf=turn(legAbove,r=>r[s].w)
    let ankleRows=legs.filter(r=>r.i>=toe.i&&r.i<calf.i)
    if(ankleRows.length<4)ankleRows=legs.slice(1,1+Math.ceil(legs.length/2))
    const ankle=turn(ankleRows,r=>-r[s].area)
    const lower=legs.filter(r=>r.i>ankle.i+2)
    // Distinguish a second boot cuff from the calf by looking for a
    // prominent expansion that also tapers *above* the peak.
    const bulge=turn(lower,r=>{
      const valley=Math.min(...lower.filter(u=>u.i>=r.i).map(u=>u[s].area))
      return (r[s].area-valley)*(r.y-ankle.y)
    })
    const kneeRows=lower.filter(r=>r.i>bulge.i)
    const knee=turn(kneeRows.length>=4?kneeRows:lower,r=>-r[s].area)
    const hip=split[s],shin=knee[s],foot=ankle[s]
    pins['thigh'+s]=[hip.x,hipY,hip.z]
    pins['shin'+s]=center(shin,knee.y)
    pins['foot'+s]=center(foot,ankle.y)
    pins['skirt'+s]=[hip.x,mid(hipY,waist.y),hip.front]
    covers['thigh'+s]=[hip.w*.46,hip.w*.46,hip.d*.36]
    covers['foot'+s]=[foot.w*.43,foot.w*.36,foot.d*.4]
    stride=Math.min(stride,(hipY-ankle.y)*.82/height)
    const base=low[s],top=high[s]
    const fore=turn(arms,r=>r[s].area)
    const handBand=arms.filter(r=>r.i<fore.i)
    // Wrist at the largest jump in the rear contour from hand to forearm.
    const palm=median(handBand.map(r=>r[s].w))||top.w
    const wrist=handBand.length>=4?choose(handBand.slice(1,-1),r=>r.y-low.y<palm*.5?-Infinity:
      rows[r.i-1][s].back-rows[r.i+1][s].back+rows[r.i+1][s].w-rows[r.i-1][s].w
      -Math.abs(r.y-low.y-palm)*.8):arms[1]
    const shoulderX=(sign<0?crest.all.left:crest.all.right)-sign*top.w*.5
    const armZ=mid(top.z,bodyDepth)
    const arm=[shoulderX,shoulderY,armZ]
    const inner=sign<0?top.right:top.left
    const line=rows.slice(high.i,crest.i+1).filter(r=>r.all)
    const bend=turn(line,r=>-r.all.w)
    const rim=sign<0?bend.all.left:bend.all.right
    const elbowX=mid(rim,inner)
    pins['arm'+s]=arm
    pins['fore'+s]=[mid(elbowX,top.x),high.y,top.z]
    pins['hand'+s]=center(wrist[s],wrist.y)
    covers['arm'+s]=[top.w*.45,top.w*.49,top.d*.39]
    covers['fore'+s]=[top.w*.38,top.w*.4,top.d*.32]
    covers['hand'+s]=[base.w*.41,base.w*.4,base.d*.37]
    const rear=box(crest.lines.filter(l=>l.back<high.core.back&&(sign<0?l.left<middle:l.right>middle)))
    pins['wing'+s]=[rear?.x??hip.x,shoulderY,rear?.z??high.core.back]
    cuts[s]={
      inner:mid(inner,sign<0?high.core.left:high.core.right),
      edge:mid(sign<0?base.right:base.left,sign<0?low.core.left:low.core.right),
      end:low.y-step*1.6,start:high.y,legWidth,
      skirt:hip.front-hip.d*.16,legTop:split.y,
      armWidth:top.w,armBack:top.back-top.w*.5
    }
    soles[s]=floor
  }
  const keys=[...Object.keys(pins),'guardR','guardL']
  // The central hanging plate can extend below the knee. Follow the
  // observed air gaps to avoid attaching the tip to either swinging leg.
  const dividers=Array(rows.length).fill(null)
  for(const r of legs){
    if(r.spans.length<3)continue
    const centerBox=box(r.spans.slice(1,-1))
    dividers[r.i]=[mid(r.R.right,centerBox.left),mid(r.L.left,centerBox.right)]
  }
  const rig={pins,keys,soles,covers,ground:floor,height,stride,cuts,dividers}
  const labels=classify(packed,rig)
  for(const s of sides){
    const foot=keys.indexOf('foot'+s)
    let y=Infinity
    for(let i=0;i<labels.length;i++)if(labels[i]===foot)y=Math.min(y,packed[9*i+1],packed[9*i+4],packed[9*i+7])
    if(!Number.isFinite(y))bad()
    soles[s]=y
  }
  return {rig,labels}
}

export function classify(packed,rig){
  const at=classifier(rig),index=Object.fromEntries(rig.keys.map((k,i)=>[k,i]))
  const ids=new Uint8Array(packed.length/24)
  for(let i=0;i<ids.length;i++){
    const k=i*9
    ids[i]=index[at((packed[k]+packed[k+3]+packed[k+6])/3,(packed[k+1]+packed[k+4]+packed[k+7])/3,
      (packed[k+2]+packed[k+5]+packed[k+8])/3)]
  }
  if(rig.anatomy){keepArmour(packed,rig,ids,index);dropScraps(packed,rig,ids,index);
    // 조각끼리 이어진 것은 본체에 가까운 쪽부터 차례로 붙는다.
    for(let n=0;n<4&&rejoin(packed,rig,ids);n++);
  }
  return ids
}
// 어깨 장갑이 넓은 날개이고 팔 뒤로 늘어진 날개와 이어져 있으면 한 장이다. 따로 돌리면 가운데가 찢어진다.
function oneWing(packed,{pins,anatomy,height,keys},ids){
  const out={}
  for(const s of sides)if(anatomy.armRear?.[s]){
    const guard=keys.indexOf('guard'+s),wing=keys.indexOf('wing'+s),seen=new Set()
    let reach=0,shared=0
    const at=i=>packed[i]+','+packed[i+1]+','+packed[i+2]
    for(let f=0;f<ids.length;f++)if(ids[f]===wing)for(let k=9*f;k<9*f+9;k+=3)seen.add(at(k))
    for(let f=0;f<ids.length;f++)if(ids[f]===guard)for(let k=9*f;k<9*f+9;k+=3){
      reach=Math.max(reach,Math.abs(packed[k]-pins['arm'+s][0]))
      if(seen.has(at(k)))shared++
    }
    if(shared>=20&&reach>.25*height)out[s]=true
  }
  return out.R||out.L?out:null
}
// 높이나 깊이로 나눈 뒤 팔다리의 본체와 떨어진 조각은, 실제로 이어진 파츠로 돌려보낸다.
// 몸통처럼 거의 함께 움직이는 파츠끼리는 옮기지 않는다.
// 날개 끝이 정강이를, 허리 뒤 장갑이 가슴을 따라 움직이지 않는다.
function rejoin(packed,{keys},ids){
  const team=k=>/^(arm|fore|hand)[RL]$/.test(k)?'arm'+k.at(-1):/^(thigh|shin|foot)[RL]$/.test(k)?'leg'+k.at(-1):k
  const teams=keys.map(team),parent=new Int32Array(ids.length).map((_,i)=>i),points=new Map()
  const root=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
  for(let f=0;f<ids.length;f++)for(let k=9*f;k<9*f+9;k+=3){
    const key=packed[k]+','+packed[k+1]+','+packed[k+2]
    if(!points.has(key))points.set(key,[])
    points.get(key).push(f)
  }
  for(const list of points.values()){
    const first=new Map()
    for(const f of list){
      const t=teams[ids[f]]
      if(first.has(t))parent[root(f)]=root(first.get(t))
      else first.set(t,f)
    }
  }
  // 면의 수는 촘촘함에 따라 달라지므로 넓이가 가장 큰 덩어리를 본체로 본다.
  const size=new Map(),main=new Map()
  const area=f=>{
    const p=9*f,[a,b,c,d,e,g]=[3,4,5,6,7,8].map((k,i)=>packed[p+k]-packed[p+i%3])
    return Math.hypot(b*g-c*e,c*d-a*g,a*e-b*d)
  }
  for(let f=0;f<ids.length;f++){const r=root(f);size.set(r,(size.get(r)??0)+area(f))}
  for(const [r,n] of size){const t=teams[ids[r]];if(!main.has(t)||n>size.get(main.get(t)))main.set(t,r)}
  // 등짐이 없는 기체에서 팔 뒤의 덮개만 깊이로 떨어져 나오면 날개 전체가 그 조각이다. 이웃이 팔뿐이면 팔로 돌려보낸다.
  const near=new Map()
  for(const list of points.values())for(const f of list)if(/^wing/.test(teams[ids[f]])&&main.get(teams[ids[f]])===root(f)){
    const t=teams[ids[f]]
    if(!near.has(t))near.set(t,new Set())
    for(const g of list)near.get(t).add(teams[ids[g]])
  }
  for(const [t,set] of near){
    const limb='arm'+t.at(-1)
    if([...set].every(k=>k===t||k===limb)&&size.get(main.get(t))<.1*(size.get(main.get(limb))??0))main.delete(t)
  }
  const votes=new Map()
  for(const list of points.values())for(const f of list){
    const r=root(f)
    if(teams[ids[r]]!=='pack'&&main.get(teams[ids[r]])===r)continue
    for(const g of list)if(main.get(teams[ids[g]])===root(g)&&root(g)!==r){
      if(!votes.has(r))votes.set(r,new Map())
      const v=votes.get(r);v.set(ids[g],(v.get(ids[g])??0)+1)
    }
  }
  const to=new Map()
  for(const [r,v] of votes){
    const t=[...v].reduce((a,b)=>b[1]>a[1]?b:a)[0],from=teams[ids[r]],goal=teams[t]
    if(/^(arm|leg)/.test(from)||from==='pack'&&goal==='root'||/^wing/.test(from)&&/^arm/.test(goal))to.set(r,t)
  }
  if(to.size){const next=ids.slice();for(let f=0;f<ids.length;f++){const t=to.get(root(f));if(t!==undefined)next[f]=t}ids.set(next)}
  return to.size>0
}
// 절단과 같은 규칙으로 팔에서 떨어진 등짐 조각의 번호를 등짐으로 바꾼다.
function dropScraps(packed,{anatomy},ids,index){
  for(const s of sides)if(anatomy.armRear?.[s]){
    const own=new Set(['arm','fore','hand'].map(k=>index[k+s])),points=new Map(),list=[],faces=[]
    for(let f=0;f<ids.length;f++)if(own.has(ids[f])){
      const k=9*f
      list.push(f)
      faces.push({ids:[k,k+3,k+6].map(i=>{
        const key=packed[i]+','+packed[i+1]+','+packed[i+2]
        if(!points.has(key))points.set(key,points.size)
        return points.get(key)
      })})
    }
    for(const i of stray(faces))ids[list[i]]=index['wing'+s]
  }
}
// 실제 절단(cut.js)과 같은 규칙으로 늘어진 허리 장갑의 번호를 정한다.
function keepArmour(packed,{pins,cuts,anatomy},ids,index){
  const legs=new Set(['thigh','shin','foot'].flatMap(k=>[index[k+'R'],index[k+'L']]))
  const points=new Map(),list=[],faces=[],top=cuts.R.legTop
  const id=i=>{
    const key=packed[i]+','+packed[i+1]+','+packed[i+2]
    if(!points.has(key))points.set(key,points.size)
    return points.get(key)
  }
  for(let f=0;f<ids.length;f++){
    if(!legs.has(ids[f]))continue
    const k=9*f,y=[packed[k+1],packed[k+4],packed[k+7]]
    list.push(f)
    faces.push({ids:[id(k),id(k+3),id(k+6)],x:packed[k],y:Math.min(...y),touch:Math.max(...y)>=top})
  }
  for(const i of hanging(faces,{axis:anatomy.axis,foot:{R:pins.footR[1],L:pins.footL[1]}}))ids[list[i]]=index.root
}
