// 하나의 분기표로 원래 면의 붓 번호와 실제 절단면을 모두 계산한다.
// 양수 쪽이 yes다. 교차 조건은 작은 거리, 합집합은 큰 거리로 나타낸다.
const split=(distance,yes,no)=>({distance,yes,no})
const above=(h,yes,no)=>split((x,y)=>y-h,yes,no)
const side=(x,p)=>x<p.root[0]?'R':'L'
const mid=(x,y)=>(x+y)/2

// trim은 어깨 장갑 아래의 팔에서만 등짐을 떼어 낸다.
// 날개와 한 장으로 이어진 어깨 장갑은 cover로 날개의 이름을 받아 함께 움직인다.
function arm(s,p,trim=limb=>limb,cover='guard'+s){
  const elbow=p['fore'+s][1],shoulder=p['arm'+s][1],top=shoulder-.22*(shoulder-elbow)
  const node=above(top,cover,trim(above(elbow,'arm'+s,above(p['hand'+s][1],'fore'+s,'hand'+s))))
  // 팔을 들면 어깨 장갑 아래가 벌어지므로 팔 윗면을 둥글게 올린다.
  const socket=typeof node.no.yes==='string'?node.no:node.no.yes
  if(socket!==node.no)node.no.dome=top
  else node.round=true
  return node
}

function leg(s,p){
  return above(p['shin'+s][1],'thigh'+s,above(p['foot'+s][1],'shin'+s,'foot'+s))
}

// 사진에서 머리의 자리를 잰 기체. 얼굴보다 앞에 있는 것은 가슴이다.
// 머리 뒤에 붙은 면은 머리로 둔다. 등짐으로 떼면 뒷머리 사진으로 만든 머리가 그 면에 가려 자리를 찾지 못한다.
// 목보다 아래로 내려온 얼굴은 얼굴 두께 안에서만 머리로 본다.
// 머리 앞이 비어 있으면 여러 면에 걸친 단면의 뚜껑이 빈 곳을 가로지르므로 평면 하나씩 차례로 자른다.
function face({face:f,headHalf},{head:[x0,y0,z0]},trunk){
  // tip은 턱 끝의 폭이다. 뾰족한 턱은 비스듬한 평면으로 자른다.
  const block=(half,back,tip=half)=>{
    const wide=y=>f.drop?half-(half-tip)*(y0-y)/f.drop:half
    const deep=split((x,y,z)=>f.front+z0-z,back===undefined?'head':split((x,y,z)=>z-z0-back,'head','chest'),'chest')
    return split((x,y)=>x0+wide(y)-x,split((x,y)=>x-x0+wide(y),deep,'chest'),'chest')
  }
  return above(y0,block(headHalf),f.drop?above(y0-f.drop,block(f.half,f.back,f.tip),trunk):trunk)
}

export function divisions(rig){
  const {pins:p,cuts,ground,height,anatomy:a}=rig
  if(!a)return sections(rig)
  const legs=split(x=>a.axis-x,leg('R',p),leg('L',p))
  const lower=a.skirt?'root':above(cuts.R.legTop,'root',legs)
  if(!a.skirt)lower.hang={axis:a.axis,foot:{R:p.footR[1],L:p.footL[1]}}
  const trunk=above(p.chest[1],'chest',lower)
  let tree=a.face?face(a,p,trunk):split((x,y,z)=>Math.min(y-p.head[1],a.crest===undefined?a.headHalf-Math.abs(x-p.head[0]):Math.max(a.headHalf-Math.abs(x-p.head[0]),y-a.crest),a.headBack===undefined?height:z-a.headBack),'head',trunk)
  for(const [s,j,sign] of [['R',0,-1],['L',1,1]]){
    if(a.joinedArms&&!a.freed?.includes(s))continue
    const place=y=>{const t=Math.max(0,Math.min(a.gaps.length-1,(y-ground)*a.gaps.length/height-.5));return [Math.floor(t),t%1]}
    const plane=a.armRear?.[s]
    // 팔 뒤에 바짝 붙은 등짐은 깊이로 갈라 등짐을 따라가게 한다.
    const trim=plane&&(limb=>Object.assign(split((x,y,z)=>{
      const [i,t]=place(y),lo=plane[i]??plane[i+1],hi=plane[i+1]??lo
      if(!lo)return height
      const [back,edge,middle]=lo.map((v,k)=>v+(hi[k]-v)*t)
      return Math.min(z-back,Math.max(edge-sign*x,z-middle))
    },limb,'wing'+s),{scraps:true}))
    // 사진에서 팔을 잰 기체는 날개가 어깨 높이까지 솟아 있으므로 어깨 장갑 뒤도 같은 깊이에서 가른다.
    const cover=a.whole?.[s]?'wing'+s:a.measured&&trim?trim('guard'+s):undefined
    const limb=arm(s,p,trim||undefined,cover)
    tree=split((x,y)=>{
      const [i,t]=place(y),lo=a.gaps[i]??a.defaultGap,hi=a.gaps[i+1]??lo
      const gap=lo[j]+(hi[j]-lo[j])*t
      // 팔 위로 떨어져 있는 귀나 뚜껑은 어깨 장갑이 아니다.
      return Math.min(y-cuts[s].end,sign*(x-gap),a.armTop===undefined?height:a.armTop-y)
    },limb,tree)
  }
  const r=a.rear
  if(!r)return tree
  const rear=split(x=>p.root[0]-a.packHalf-x,'wingR',split(x=>x-p.root[0]-a.packHalf,'wingL','pack'))
  return split((x,y,z)=>Math.max(Math.min(y-r.y,r.z-z),Math.min(y-r.low,r.deep-z)),rear,tree)
}

// 등 장비가 없는 기체의 정밀 단면 규칙. 가운데 늘어진 장갑은 양쪽 다리와 분리한다.
function sections({pins:p,cuts,ground,height,dividers}){
  const rear=s=>mid(p.pack[2],p['arm'+s][2])
  const half=(r,l)=>split(x=>p.root[0]-x,r,l)
  const wing=s=>split((x,y,z)=>Math.min(y-p['wing'+s][1],mid(p['wing'+s][2],rear(s))-z),'wing'+s,'pack')
  const upper=split((x,y,z)=>rear(side(x,p))-z,half(wing('R'),wing('L')),above(p.head[1],'head','chest'))
  function hip(s){
    const t=cuts[s],width=Math.abs(p['thigh'+s][0]-p.root[0])-.55*t.legWidth
    return split((x,y,z)=>Math.min(y-t.legTop,z-t.skirt),'skirt'+s,
      split((x,y)=>Math.min(y-t.legTop,width-Math.abs(x-p.root[0])),'root',leg(s,p)))
  }
  const lower=split((x,y)=>{
    const level=Math.floor((y-ground)*dividers.length/height)
    const d=dividers[level]||dividers[level+1]||dividers[level-1]
    return Math.max(y-p['thigh'+side(x,p)][1],d?Math.min(x-d[0],d[1]-x):-Infinity)
  },'root',half(hip('R'),hip('L')))
  let tree=above(p.chest[1],upper,lower)
  for(const s of ['R','L']){
    const sign=s==='R'?-1:1,t=cuts[s],shoulder=p['arm'+s],elbow=p['fore'+s]
    tree=split((x,y,z)=>{
      const mix=Math.min(1,Math.max(0,(y-t.end)/(t.start-t.end)))
      const boundary=y>t.start?mid(shoulder[0]-sign*t.armWidth*.37,t.inner):t.edge+(t.inner-t.edge)*mix
      return Math.min(y-t.end,sign*(x-boundary),Math.max(z-Math.min(rear(s),t.armBack),elbow[1]-y),shoulder[1]+t.armWidth-y)
    },arm(s,p),tree)
  }
  return tree
}

export function classifier(rig){
  const tree=divisions(rig)
  return (x,y,z)=>{
    let node=tree
    while(node.distance)node=node.distance(x,y,z)>0?node.yes:node.no
    return node
  }
}
