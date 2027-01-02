import {Vector3,Quaternion,Matrix4,Euler} from '../../t.js'
import {solveLeg} from '../rig-trial/motion.js'

const V=(...a)=>new Vector3(...a)
const mix=(a,b,t)=>a+(b-a)*t
function ease(t,a,b){
  const u=Math.min(1,Math.max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
const rotation=(yaw,pitch,roll=0)=>new Quaternion().setFromEuler(new Euler(-pitch,yaw,roll,'YXZ'))
const radians=d=>d*Math.PI/180
const pin=(rig,id)=>V(...rig.pins[id])
const quat=m=>new Quaternion().setFromRotationMatrix(m)
function joint(p,q,at=p){
  const m=new Matrix4().makeRotationFromQuaternion(q)
  return m.setPosition(at.clone().sub(p.clone().applyMatrix4(m)))
}

export const sheathTime=.86,releaseTime=.65
export const weapons={
  katana:{id:'katana',name:'카타나',label:'내려베기',impact:14/60,duration:36/60,reach:5.25,halfAngle:radians(78),damage:2,push:1.05,
    attack:katanaPose,draw:.30},
  saber:{id:'saber',name:'빔 세이버',label:'가로베기',impact:.18,duration:.45,reach:4.95,halfAngle:radians(56),damage:2,push:.6,
    attack:saber,alternate:true,trail:0xff8aca}
}
export function timing(weapon,drawing){
  const lead=drawing?weapon.draw:0
  return {duration:weapon.duration+lead,impact:weapon.impact+lead}
}

// 기준축은 기체 원점에 남겨 두고 골반만 두 발 사이에서 이동한다.
// 왼발 고정. 오른발은 내려치는 동안에만 반 보 앞서고 잔심 뒤에 거둔다.
function stance(rig,m,p,weight){
  // 떠 있는 스커트 기체는 디딜 발이 없으므로 몸을 거의 낮추지 않는다.
  const H=rig.height,root=pin(rig,'root'),afloat=rig.anatomy?.skirt
  const base=root.clone().applyMatrix4(m.root)
  const goals=[]
  const hips=base.clone().addScaledVector(V(p.shift,-p.drop*(afloat?.3:1),p.forward),H*weight)
  const q=rotation(p.hipYaw*weight,0).multiply(quat(m.root))
  for(const s of ['L','R']){
    const sign=s==='R'?-1:1
    const [a,b,c]=['thigh','shin','foot'].map(k=>pin(rig,k+s))
    const leg=a.distanceTo(b)+b.distanceTo(c)
    const foot=c.clone().applyMatrix4(m['foot'+s])
    const stride=Math.min(H,leg*2.55)*weight
    foot.x+=sign*.047*stride
    foot.z+=(s==='R'?.054+.127*p.step:-.072)*stride
    if(s==='R')foot.y+=p.lift*.031*stride
    const offset=a.clone().sub(root).applyQuaternion(q)
    const hip=hips.clone().add(offset)
    const dy=Math.sqrt(Math.max(0,(leg-.00001)**2-(hip.x-foot.x)**2-(hip.z-foot.z)**2))
    if(!afloat)hips.y=Math.min(hips.y,foot.y+dy-offset.y)
    goals.push({s,sign,a,b,c,foot,offset})
  }
  m.root=joint(root,q,hips)
  for(const {s,sign,a,b,c,foot,offset} of goals){
    const start=hips.clone().add(offset)
    const leg=solveLeg(a,b,c,start,foot,V(sign*.58,0,1))
    m['thigh'+s]=leg.upper;m['shin'+s]=leg.lower
    m['foot'+s]=joint(c,rotation(sign*(s==='L'?.34:.09)*weight,0),leg.end)
    const skirt=pin(rig,'skirt'+s)
    const flex=Math.atan2(leg.knee.z-start.z,start.y-leg.knee.y)
    m['skirt'+s]=m.root.clone().multiply(joint(skirt,rotation(0,flex*.82,sign*.15*weight)))
  }
}

// 양팔을 따로 뻗으면 손잡이가 갈라진다. 두 손목이 모두 닿는 영역으로 검 전체를 옮긴다.
function solveGrip(rig,m,blade,grip,gap,palm,hold=1,join=1){
  const H=rig.height,axis=V(0,0,1).applyQuaternion(blade)
  const arms=['R','L'].map(s=>{
    const sign=s==='R'?-1:1
    const [a,b,c]=['arm','fore','hand'].map(k=>pin(rig,k+s))
    const shoulder=a.clone().applyMatrix4(m.chest)
    // 손바닥 중심을 칼자루에 맞춘다. 손목 핀은 그만큼 바깥에 남는다.
    const hand=blade.clone().multiply(rotation(0,-Math.PI/2,-sign*Math.PI/2))
    const offset=axis.clone().multiplyScalar(s==='R'?0:-gap).sub(palm(s).applyQuaternion(hand))
    const radius=a.distanceTo(b)+b.distanceTo(c)-.001*H
    const center=shoulder.clone().sub(offset)
    const amount=s==='R'?hold:join
    return {s,sign,a,b,c,shoulder,offset,hand,radius,center,amount}
  })
  for(let i=0;i<12;i++){
    let fits=true
    for(const {center,radius,amount} of arms){
      if(amount<1||center.distanceTo(grip)<=radius)continue
      fits=false
      // 가능한 한 좌우 위치를 지켜 칼날이 정중선에서 벗어나지 않게 한다.
      const r2=radius**2-(center.x-grip.x)**2
      if(r2>0){
        const k=Math.min(1,Math.sqrt(r2)/Math.hypot(grip.y-center.y,grip.z-center.z))
        grip.y=mix(center.y,grip.y,k);grip.z=mix(center.z,grip.z,k)
      }else grip.sub(center).setLength(radius).add(center)
    }
    if(fits)break
  }
  for(const {s,sign,a,b,c,shoulder,offset,hand,amount} of arms){
    const start=c.clone().applyMatrix4(m['hand'+s])
    if(s==='L')start.lerp(shoulder.clone().addScaledVector(V(.175,-.08,-.014),H),hold)
    const wrist=start.lerp(grip.clone().add(offset),amount)
    hand.slerp(quat(m['hand'+s]),1-amount)
    const pole=V(sign*1.1,-.78,mix(-.62,.24,amount))
    const arm=solveLeg(a,b,c,shoulder,wrist,pole)
    const axisFore=arm.end.clone().sub(arm.knee).normalize()
    arm.lower.premultiply(joint(arm.end,new Quaternion().setFromAxisAngle(axisFore,sign*.66*amount)))
    m['arm'+s]=arm.upper;m['fore'+s]=arm.lower
    m['hand'+s]=joint(c,hand,arm.end)
    const plate=quat(m.chest).slerp(quat(arm.upper),.38)
    m['guard'+s]=joint(a,plate,shoulder)
  }
}

// 60 Hz. 골반이 먼저 가속하고 양손, 칼끝 순으로 따라온다.
// 칼끝은 13~14프레임에 가장 멀리 이동한다. 충격은 감쇠시킨 두 번의 작은 각변위로 받는다.
function katana(t){
  const f=Math.min(36,t*60),back=ease(f,22,36)
  const coil=ease(f,0,3),raise=ease(f,1.8,9),drive=ease(f,8,13.75)
  const hands=ease(f,9.5,14),snap=Math.min(1,Math.max(0,(f-9)/5))**2.13
  const step=ease(f,8,14)-ease(f,24,34)
  const lift=Math.sin(Math.PI*step)**2
  const shock=ease(f,14,15.4)-1.26*ease(f,15.4,17)+.26*ease(f,17,19)
  const set=(start,wind,end,cut=drive)=>mix(mix(mix(start,wind,raise),end,cut),start,back)
  return {
    hipYaw:set(.09,-.135,.33),yaw:set(.15,-.115,.435,ease(f,8.6,14)),
    lean:set(.14,.138,.445)-.024*shock+.045*coil*(1-raise),
    drop:set(.065,.097,.095)+.016*coil*(1-raise)-.003*shock,
    shift:set(0,.012,-.023),forward:set(.005,-.014,.067),step,lift,
    y:set(-.086,.258,-.137,hands)-.014*coil*(1-raise)+.006*shock,
    z:set(.288,.177,.314,hands)+.076*Math.sin(Math.PI*raise)+.095*Math.sin(Math.PI*hands)-.007*shock,
    pitch:set(.37,2.61,-.81,snap)+.052*shock
  }
}

function torso(rig,m,chest,yaw,lean){
  const delta=joint(chest,rotation(yaw,-lean),chest.clone().applyMatrix4(m.root)).multiply(m.chest.clone().invert())
  for(const id of ['chest','pack','wingR','wingL','head','armL','foreL','handL','armR','foreR','handR'])m[id]=delta.clone().multiply(m[id])
  const head=pin(rig,'head')
  m.head=joint(head,rotation(.18*yaw,-.32*lean),head.clone().applyMatrix4(m.head))
}

// 빔 세이버는 오른손만 쓴다. 허리와 팔꿈치가 선행하고 손목이 뒤따라 수평으로 꺾인다.
// side는 칼이 출발하는 쪽이다. -X에서 시작한 베기의 회수는 +X 쪽 다음 준비와 일치한다.
function saber(rig,m,state,gear){
  const {height:H}=rig,{mode,angle,palm,blocking}=gear
  const {move,side=-1}=state
  const t=move==='attack'?state.age:0
  const prepare=ease(t,0,.112),recover=ease(t,.246,.45),active=prepare-recover
  const waist=side*(1-2*ease(t,.074,.23))
  const sweep=side*(1-2*ease(t,.097,.247))
  const wrist=side*(1-2*ease(t,.118,.242))
  const extension=ease(t,.089,.18)-ease(t,.18,.261)
  const idle=mode!=='walk'&&mode!=='kick'&&!blocking
  if(idle){
    stance(rig,m,{hipYaw:.08+.16*waist,drop:.052+.012*active,forward:.012+.02*extension,
      shift:waist*.014,step:0,lift:0},.55)
    torso(rig,m,pin(rig,'chest'),.19+waist*(.18+.17*active),.065+.085*extension)
    const shoulder=pin(rig,'armL')
    m.guardL=joint(shoulder,quat(m.chest),shoulder.clone().applyMatrix4(m.chest))
    // 반대팔은 균형만 잡는다. 손잡이 쪽으로 끌어오지 않는다.
    const elbow=pin(rig,'foreL').applyMatrix4(m.foreL)
    const flex=joint(elbow,rotation(.18,.54-.21*waist))
    for(const key of ['foreL','handL'])m[key].premultiply(flex)
  }
  const [a,b,c]=['armR','foreR','handR'].map(id=>pin(rig,id))
  const shoulder=a.clone().applyMatrix4(m.chest)
  const root=pin(rig,'root').applyMatrix4(m.root)
  const across=sweep*(.131+.046*active)
  // 팔이 짧은 사진 기체는 시작부터 손을 높여 베는 동안 높이를 유지한다.
  const reach=a.distanceTo(b)+b.distanceTo(c)
  const level=Math.max(.091,(a.y-rig.pins.root[1]-.43*reach)/H)
  const grip=root.clone().addScaledVector(V(-.084+across,
    level+.021*active,.225+.052*sweep+.116*extension),H)
  const yaw=.066+wrist*(.97+.47*active)
  const pitch=mix(.66+radians(angle),-.052,active)
  const blade=rotation(yaw,pitch,.28+.83*active)
  const hand=blade.clone().multiply(rotation(0,-Math.PI/2,Math.PI/2))
  const center=palm('R').applyQuaternion(hand)
  const wristTarget=grip.sub(center).sub(shoulder)
  const radius=Math.sqrt(Math.max(0,(reach-.001*H)**2-wristTarget.y**2))
  const factor=Math.min(1,radius/Math.max(1e-7,Math.hypot(wristTarget.x,wristTarget.z)))
  wristTarget.x*=factor;wristTarget.z*=factor
  const arm=solveLeg(a,b,c,shoulder,wristTarget.add(shoulder),V(-1,-.79,-.35))
  m.armR=arm.upper;m.foreR=arm.lower
  m.handR=joint(c,hand,arm.end)
  m.guardR=joint(a,quat(m.chest).slerp(quat(arm.upper),.34),shoulder)
  return {grip:arm.end.clone().add(center),blade,open:1}
}

export function meleePose(rig,m,weapon,state,gear){
  return weapon.attack(rig,m,state,gear,weapon)
}

function katanaPose(rig,m,state,gear,weapon){
  const {sheath,offset,edgeLength,angle,gap,palm,mode,blocking}=gear,H=rig.height
  const {move,age=0}=state
  const drawing=move==='draw'&&sheath
  const stowing=move==='sheathe'||drawing&&age<weapon.draw
  const stowed=move==='stowed'||move==='sheathe'&&age>=sheathTime
  const time=drawing?age-weapon.draw:move==='attack'?age:0
  const p=katana(Math.max(time,0))
  const s=drawing?Math.max(0,1-age/weapon.draw)*sheathTime:stowing?age:0
  const align=ease(s,0,.28),release=ease(s,releaseTime,sheathTime)
  const open=stowed?0:1-ease(s,.28,releaseTime)
  const armed=!stowed&&!blocking
  const stanceWeight=armed&&mode!=='walk'&&mode!=='kick'?1-align:0
  if(stanceWeight)stance(rig,m,p,stanceWeight)
  if(armed&&mode!=='walk'&&mode!=='kick')torso(rig,m,pin(rig,'chest'),mix(p.yaw,1.13,align)*(1-release),mix(p.lean,.19,align)*(1-release))
  const root=pin(rig,'root').applyMatrix4(m.root)
  const at=v=>root.clone().addScaledVector(v,H)
  const shoulders=pin(rig,'armR').lerp(pin(rig,'armL'),.5).applyMatrix4(m.chest)
  const grip=shoulders.clone().addScaledVector(V(0,p.y,p.z),H)
  grip.x=rig.pins.root[0]
  // 타격 시점의 칼끝 높이는 기체마다 다르다. 짧은 다리와 긴 사진 칼에도 여유를 둔다.
  const tip=gear.tip
  const minPitch=Math.asin(Math.max(-1,Math.min(0,(rig.ground+.027*H-grip.y)/tip.length())))-Math.atan2(tip.y,tip.z)
  const pitch=Math.max(minPitch,p.pitch+radians(angle)*(1-ease(time,0,.12)+ease(time,.4,.6)))
  let blade=rotation(0,pitch),mouth,caseRotation
  if(sheath){
    caseRotation=rotation(3.045,-.23+radians(sheath.angle))
    mouth=at(V(.163+sheath.x,.002+sheath.y,.116+sheath.z))
    const dock=mouth.clone().sub(offset.clone().applyQuaternion(caseRotation))
    const a=pin(rig,'armR'),b=pin(rig,'foreR'),c=pin(rig,'handR')
    const chest=pin(rig,'chest'),pivot=chest.clone().applyMatrix4(m.root)
    const shoulder=a.clone().sub(chest).applyQuaternion(rotation(1.13,-.19)).add(pivot)
    const center=shoulder.add(palm('R').applyQuaternion(caseRotation.clone().multiply(rotation(0,-Math.PI/2,Math.PI/2))))
    dock.sub(center).clampLength(Math.abs(a.distanceTo(b)-b.distanceTo(c))+.002*H,a.distanceTo(b)+b.distanceTo(c)-.003*H).add(center)
    mouth.copy(dock).add(offset.clone().applyQuaternion(caseRotation))
    if(stowed)return {grip:dock,blade:caseRotation,mouth,caseRotation,open}
    if(stowing){
      blade=rotation(2.99*align,mix(pitch,-.25,align)).slerp(caseRotation,1-open)
      grip.lerp(at(V(.10,.105,.395)),align).lerp(dock,1-open)
    }
  }
  if(armed)solveGrip(rig,m,blade,grip,gap,palm,1-release,1-ease(s,0,.15))
  else grip.copy(pin(rig,'handR').add(palm('R')).applyMatrix4(m.handR))
  if(sheath&&stowing){
    if(open<1){
      mouth.copy(grip).add(offset.clone().add(V(0,0,edgeLength*open)).applyQuaternion(blade))
      caseRotation=blade
    }else if(align){
      const far=at(V(.10,.105,.395)).add(offset.clone().add(V(0,0,edgeLength)).applyQuaternion(rotation(2.99,-.25)))
      mouth.lerp(far,align);caseRotation.slerp(rotation(2.99,-.25),align)
    }
  }
  return {grip,blade,mouth,caseRotation,open}
}

export function preview(weapon,mode,time,sheath){
  if(!weapon)return
  if(weapon.alternate&&mode==='punch'){
    const n=Math.floor(time/weapon.duration)
    return {move:'attack',age:time-n*weapon.duration,side:n%2?1:-1}
  }
  if(mode==='punch'||mode==='draw'||mode==='sheathe'){
    const duration=mode==='sheathe'?sheathTime:timing(weapon,mode==='draw').duration
    return {move:mode==='punch'?'attack':mode,age:Math.min(duration,time%(duration+.46))}
  }
  return {move:sheath?'stowed':'ready'}
}
