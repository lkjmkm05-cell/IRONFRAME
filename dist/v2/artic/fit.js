// Rest frame: upright, arms down and separated at the waist, +Z forward.
// Work entirely from the silhouettes of horizontal triangle intersections.
// Neither an appearance model nor a landmark table is used.
import {anatomy,region as anatomicalRegion} from './anatomy.js'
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
function between(a,b,t){return a+(b-a)*t}
export function fit(packed){
  if(!packed.length||packed.length%24||!packed.every(Number.isFinite))bad()
  const plan=anatomy(packed,sections)
  // 등 장비가 없고 세밀한 단면 규칙이 통하는 기체는 기존 계산을 그대로 쓴다.
  if(!plan.rig.anatomy.rear)try{return fitSections(packed)}catch{}
  const {rig}=plan,labels=classify(packed,rig)
  for(const s of sides){
    const foot=rig.keys.indexOf('foot'+s)
    let y=Infinity
    for(let i=0;i<labels.length;i++)if(labels[i]===foot)y=Math.min(y,packed[9*i+1],packed[9*i+4],packed[9*i+7])
    if(!Number.isFinite(y))bad()
    rig.soles[s]=y
  }
  return {rig,labels}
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
  const {pins:p,keys,cuts}=rig
  const index=Object.fromEntries(keys.map((k,i)=>[k,i]))
  const ids=new Uint8Array(packed.length/24)
  function region(x,y,z){
    const s=x<p.root[0]?'R':'L',sign=s==='R'?-1:1
    const t=cuts[s],pin=k=>p[k+s]
    const shoulder=pin('arm'),elbow=pin('fore'),wrist=pin('hand'),wing=pin('wing')
    const mix=Math.min(1,Math.max(0,(y-t.end)/(t.start-t.end)))
    const boundary=y>t.start?mid(shoulder[0]-sign*t.armWidth*.37,t.inner):between(t.edge,t.inner,mix)
    const rear=mid(p.pack[2],shoulder[2])
    if(y>=t.end&&sign*(x-boundary)>0&&(z>Math.min(rear,t.armBack)||y<elbow[1])&&y<shoulder[1]+t.armWidth){
      if(y<wrist[1])return 'hand'+s
      if(y<elbow[1])return 'fore'+s
      if(y>shoulder[1]-.22*(shoulder[1]-elbow[1]))return 'guard'+s
      return 'arm'+s
    }
    if(y>=p.chest[1]){
      if(z<rear){
        if(y>wing[1]&&z<mid(wing[2],rear))return 'wing'+s
        return 'pack'
      }
      return y>p.head[1]?'head':'chest'
    }
    if(y>pin('thigh')[1])return 'root'
    const level=Math.floor((y-rig.ground)*rig.dividers.length/rig.height)
    const divider=rig.dividers[level]||rig.dividers[level+1]||rig.dividers[level-1]
    if(divider&&x>divider[0]&&x<divider[1])return 'root'
    if(y>t.legTop&&z>t.skirt)return 'skirt'+s
    if(y>t.legTop&&sign*(x-p.root[0])<Math.abs(pin('thigh')[0]-p.root[0])-.55*t.legWidth)return 'root'
    if(y>pin('shin')[1])return 'thigh'+s
    if(y>pin('foot')[1])return 'shin'+s
    return 'foot'+s
  }
  for(let i=0;i<ids.length;i++){
    const k=i*9
    const at=rig.anatomy?(...point)=>anatomicalRegion(rig,...point):region
    ids[i]=index[at((packed[k]+packed[k+3]+packed[k+6])/3,(packed[k+1]+packed[k+4]+packed[k+7])/3,
      (packed[k+2]+packed[k+5]+packed[k+8])/3)]
  }
  return ids
}
