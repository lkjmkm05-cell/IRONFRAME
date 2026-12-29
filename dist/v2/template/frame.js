// Template slots are defined *before* looking at the silhouettes. A slot is
// a search interval, never a shape. Empty slots stay empty. Adjacent slots
// intentionally observe some of the same samples around their common pivot.
const mix=(a,b,t)=>a+(b-a)*t
const unit=x=>Math.max(0,Math.min(1,x))
const at=(a,b,y,k=0)=>mix(a[k],b[k],unit((y-a[1])/(b[1]-a[1])))
const sides=['R','L']
const limb=['arm','fore','hand','thigh','shin','foot','skirt','wing']

export function frame(input){
  // Whitelist inputs. In particular, neither painted regions, dividers,
  // old mesh indices, covers nor colour rules participate in fitting.
  const {height,ground,stride,soles,pins}=input
  const keys=['root','chest','head','pack',...sides.flatMap(s=>limb.map(k=>k+s))]
  if(![height,ground,stride,soles?.L,soles?.R].every(Number.isFinite)||height<=0)
    throw Error('기준 높이와 발바닥 위치를 확인하세요.')
  const p={}
  for(const id of keys){
    const q=pins?.[id]
    if(q?.length!==3||!q.every(Number.isFinite))throw Error(id+' 관절 위치를 확인하세요.')
    p[id]=Array.from(q)
  }
  for(const s of sides){
    for(const chain of [['arm','fore','hand'],['thigh','shin','foot']]){
      const [a,b,c]=chain.map(k=>p[k+s][1])
      if(!(a>b&&b>c))throw Error('팔다리를 내린 자세에서 관절 순서를 확인하세요.')
    }
  }
  if(!(p.head[1]>p.chest[1]&&p.chest[1]>p.root[1]&&p.armL[0]>p.armR[0]))
    throw Error('몸통의 중심과 좌우 어깨를 확인하세요.')
  keys.push('guardR','guardL')
  return {height,ground,stride,soles:{...soles},keys,pins:p}
}

export function slots(rig,step=0){
  const {pins:p,soles,height:H,ground}=rig
  const slots=[]
  function add(id,top,bottom,within,plate=false){
    slots.push({id,top,bottom,within,plate})
  }
  const {head,root,chest,pack}=p,top=ground+H*1.06
  const center=root[0],neck=head[1],waist=chest[1]
  const spare=(waist-root[1])*.16
  const side=x=>x<center?'R':'L'
  const half=s=>Math.abs(p['arm'+s][0]-center)
  const cap=s=>Math.abs(head[0]-p['arm'+s][0])*.54
  function trunk(x,y){
    const s=side(x),a=p['arm'+s],b=p['fore'+s],c=p['hand'+s]
    const axis=y>b[1]?at(a,b,y):at(b,c,y)
    const hip=p['thigh'+s][0]
    return Math.abs(x-center)<Math.abs(axis-center)-Math.min(Math.abs(axis-hip)*.39,half(s)*.43)
  }
  const spine=mix(pack[2],chest[2],.63)
  add('head',top,neck-spare,(x,y,z)=>Math.abs(x-head[0])<cap(side(x))&&z>spine,true)
  add('chest',neck+spare,waist-spare,(x,y,z)=>trunk(x,y)&&(z>=spine||Math.abs(x-center)>half(side(x))*.6))
  add('pack',neck+Math.abs(neck-pack[1]),waist-spare,
    (x,y,z)=>z<spine&&Math.abs(x-center)<half(side(x))*.64)
  add('root',waist+spare,Math.min(p.thighL[1],p.thighR[1])-spare*1.75,
    (x,y,z)=>trunk(x,y)&&z<p['skirt'+side(x)][2])
  for(const s of sides){
    const k=s==='L'?1:-1,dist=x=>k*(x-center)
    const [a,e,w,h,n,f,sk,g]=limb.map(id=>p[id+s])
    const armSpan=a[1]-e[1],legSpan=h[1]-n[1]
    const join=Math.min(armSpan,e[1]-w[1])*.14
    const hinge=Math.min(legSpan,n[1]-f[1])*.12
    const edge=dist(a[0]),span=Math.min(edge,armSpan)
    const outer=(x,y)=>dist(x)>0&&!trunk(x,y)
    // Leave travel room under outboard plates, keeping the shoulder socket
    // against the chest even when the upper arm swings forward.
    const arm=(x,y,z)=>outer(x+k*join*.56,y)&&Math.abs(x-at(a,e,y))<span*.48&&
      Math.abs(z-at(a,e,y,2))<span*.48
    const fore=(x,y)=>outer(x,y)&&Math.abs(x-at(e,w,y))<span*.76
    const mount=mix(a[1],g[1],.3)
    // Outboard decorations use their own slot and do not inherit arm rotation.
    add('wing'+s,top,Math.min(a[1],g[1])-join,(x,y)=>
      k*(x-head[0])>cap(s)+1.4*step&&(y>=mount||(dist(x)>edge+span*.51&&y>a[1]+join)),true)
    add('guard'+s,mount+join,a[1]-armSpan*.32,
      (x,y)=>dist(x)>edge*.59&&dist(x)<edge+span*.51)
    add('arm'+s,a[1]+join,e[1]-join,arm)
    add('fore'+s,e[1]+join,w[1]-join,fore)
    add('hand'+s,w[1]+join,w[1]-(e[1]-w[1])*.93,
      (x,y)=>outer(x,y)&&dist(x)>mix(dist(h[0]),dist(w[0]),.65)&&Math.abs(x-w[0])<span*.53)
    const plateDepth=mix(h[2],sk[2],.54)
    const apron=sk[1]-(sk[1]-h[1])*2.25
    add('skirt'+s,sk[1]+join,apron,(x,y,z)=>
      dist(x)>=0&&dist(x)<mix(dist(w[0]),dist(h[0]),.68)&&z>=plateDepth,true)
    const leg=(x,y,z)=>dist(x)>0&&Math.abs(x-at(h,n,y))<dist(h[0])&&
      (y<apron||z<=plateDepth+join)
    add('thigh'+s,h[1]+hinge,n[1]-hinge,leg)
    add('shin'+s,n[1]+hinge,f[1]-hinge,(x,y)=>dist(x)>0)
    add('foot'+s,f[1]+hinge,soles[s],x=>dist(x)>0)
  }
  return slots
}
