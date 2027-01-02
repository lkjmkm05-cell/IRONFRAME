import * as T from '../../t.js'
import {model} from './models.js'

// 사진 좌표에서 잡을 점을 고른다. u는 오른쪽, v는 아래쪽으로 증가한다.
export function settings(type){
  return {u:type==='blade'?.14:type==='gun'?.25:.5,v:type==='gun'?.73:.5,scale:1,angle:0,flip:false,turn:false,bulge:1}
}
const lengths={blade:.48,gun:.31,shield:.42}
// 길쭉한 소총을 권총 길이로 줄이면 손에 파묻힌다. 가로세로 비만큼 늘린다.
function reach({type,mesh}){
  const box=mesh?.box
  return type==='gun'&&box?Math.min(.46,Math.max(.31,.13*box.w/box.h)):lengths[type]
}
// 무기는 손 관절에, 방패는 아래팔 한가운데의 바깥면에 붙는다.
export function anchor(item,rig,id){
  const at=new T.Vector3(...rig.pins[id])
  if(item.type!=='shield')return at
  if(id==='foreL')at.lerp(new T.Vector3(...rig.pins.handL),.5)
  // 관절 덮개의 반지름은 팔 반폭의 약 0.7배다.
  at.x+=(rig.covers[id]?.[0]??.03*rig.height)*1.45+item.mesh.depth*.5*lengths.shield*rig.height*item.adjust.scale
  return at
}
export function mountTransform(item,rig,id){
  const {u,v,scale,angle,flip,turn:over}=item.adjust,b=item.mesh.box,l=Math.max(b.w,b.h)
  const shield=item.type==='shield'
  const length=rig.height*reach(item)*scale
  const size=new T.Matrix4().makeScale(flip?-length:length,over?-length:length,length)
  const grip=new T.Matrix4().makeTranslation(-((u-.5)*b.w/l),-(.5-v)*b.h/l,0)
  const turn=new T.Matrix4().makeRotationZ((angle+(shield?0:item.type==='blade'?18:0))*Math.PI/180)
  const plane=new T.Matrix4().makeRotationY(shield?Math.PI/2:-Math.PI/2)
  return new T.Matrix4().setPosition(anchor(item,rig,id)).multiply(plane).multiply(turn).multiply(size).multiply(grip)
}
// 쥐는 각도는 들고 다닐 때의 모습이다. 겨눌 때는 총구가 앞을 향하게 되돌린다.
// 총구를 돌리려고 각도를 거의 반 바퀴 준 경우는 그 방향을 총구로 본다.
export function aimed(adjust,amount){
  const goal=Math.abs(adjust.angle)>135?Math.sign(adjust.angle)*180:0
  return {...adjust,angle:adjust.angle+(goal-adjust.angle)*amount}
}
function sweep(t,a,b){
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
// 주먹 동작 위에 얹는다. 팔은 바깥에서 안으로 휘두르고, 손목은 날을 뒤로 젖혔다가 앞으로 내려친다.
// 타격 시점(주먹의 최대 신전)에 날이 앞을 향한다.
export function slash(rig,phase,m){
  const t=phase-Math.floor(phase)
  const wind=sweep(t,.02,.24),hit=sweep(t,.24,.49),end=sweep(t,.5,.95)
  const yaw=-.82*wind+1.22*hit-.4*end
  if(!yaw)return
  const a=new T.Vector3(...rig.pins.armR).applyMatrix4(m.armR)
  const rotation=new T.Matrix4().makeRotationY(yaw)
  rotation.setPosition(a.clone().sub(a.clone().applyMatrix4(rotation)))
  for(const key of ['armR','foreR','handR','guardR'])m[key].premultiply(rotation)
  const wrist=new T.Vector3(...rig.pins.handR).applyMatrix4(m.handR)
  const swing=new T.Matrix4().makeRotationX(-.6*wind+2*hit-1.4*end)
  swing.setPosition(wrist.clone().sub(wrist.clone().applyMatrix4(swing)))
  m.handR.premultiply(swing)
}
// 팔을 어깨부터 차례로 목표 방향까지 돌린다. 목표는 기체 좌표의 회전이다.
export function steer(rig,m,side,goals,amount){
  const spin=(id,goal,pin,at)=>{
    const now=new T.Quaternion().setFromRotationMatrix(m[id])
    m[id]=new T.Matrix4().makeRotationFromQuaternion(now.slerp(goal,amount))
    m[id].setPosition(at.sub(pin.clone().applyMatrix4(m[id])))
  }
  const [a,b,c]=['arm','fore','hand'].map(k=>new T.Vector3(...rig.pins[k+side]))
  const shoulder=a.clone().applyMatrix4(m['arm'+side])
  spin('arm'+side,goals.arm,a,shoulder)
  spin('fore'+side,goals.fore,b,b.clone().applyMatrix4(m['arm'+side]))
  spin('hand'+side,goals.hand,c,c.clone().applyMatrix4(m['fore'+side]))
}
export const along=(rig,from,to,direction)=>new T.Quaternion().setFromUnitVectors(
  new T.Vector3(...rig.pins[to]).sub(new T.Vector3(...rig.pins[from])).normalize(),direction.normalize())
// 총구가 향할 방향. 기체보다 낮게 떠 있는 드론을 조금 내려다본다.
const sight=yaw=>new T.Quaternion().setFromEuler(new T.Euler(.13,yaw,0,'YXZ'))
// 걷기와 대기 동작 위에 총을 겨누거나 방패를 드는 팔을 얹는다.
export function brace(actor,m){
  const {rig,ready,gun}=actor
  if(gun&&ready?.aim){
    const {aim,yaw,recoil}=ready,view=sight(yaw)
    const toward=(x,y)=>new T.Vector3(x,y,1).applyQuaternion(view)
    const fore=along(rig,'foreR','handR',toward(.06,.05+.24*recoil))
    steer(rig,m,'R',{arm:along(rig,'armR','foreR',toward(-.1,-1+.12*recoil)),fore,hand:fore},aim)
  }
  gun?.point(m,ready?.aim??0,sight(ready?.yaw??0))
  if(actor.shield&&ready?.block){
    // 아래팔의 바깥면에 붙은 방패가 세워진 채 정면을 보게 한다.
    const fore=new T.Quaternion().setFromEuler(new T.Euler(-.12,-1.42,0,'YXZ'))
    steer(rig,m,'L',{arm:along(rig,'armL','foreL',new T.Vector3(-.3,-.42,1)),fore,hand:fore},ready.block)
  }
}
// 볼록함 1은 사진에서 읽은 높이, 0은 납작한 판이다. 1을 넘으면 방패 폭에 맞춰 더 솟는다.
export function raise({position,lift,extra},bulge=1){
  const out=new Float32Array(position)
  if(lift)for(let i=0;i<lift.length;i++)out[3*i+2]+=lift[i]*Math.min(1,bulge)+extra[i]*Math.max(0,bulge-1)
  return out
}
// 서 있는 자세에서 방패 안쪽 면을 뚫고 나오는 몸의 높이. 그만큼 바깥으로 민다.
// 등짐의 공처럼 limit보다 더 튀어나온 것까지 피하면 방패가 팔에서 떨어져 보이므로 넘긴다.
export function clearance(points,mesh,bulge,matrix,limit){
  const n=48,inner=new Float32Array(n*n).fill(NaN),z=raise(mesh,bulge),{indices,cap}=mesh
  for(let i=cap;i<2*cap;i+=3){
    const [a,b,c]=[0,1,2].map(k=>{const j=3*indices[i+k];return [(z[j]+.5)*n-.5,(z[j+1]+.5)*n-.5,z[j+2]]})
    const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    if(Math.abs(area)<1e-9)continue
    for(let y=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])));y<=Math.min(n-1,Math.max(a[1],b[1],c[1]));y++)
      for(let x=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])));x<=Math.min(n-1,Math.max(a[0],b[0],c[0]));x++){
        const u=((b[0]-x)*(c[1]-y)-(b[1]-y)*(c[0]-x))/area,v=((c[0]-x)*(a[1]-y)-(c[1]-y)*(a[0]-x))/area
        if(u>=-1e-6&&v>=-1e-6&&u+v<=1+1e-6)inner[y*n+x]=u*a[2]+v*b[2]+(1-u-v)*c[2]
      }
  }
  const back=matrix.clone().invert(),p=new T.Vector3(),unit=new T.Vector3().setFromMatrixColumn(matrix,2).length()
  let push=0
  for(let i=0;i<points.length;i+=3){
    p.fromArray(points,i).applyMatrix4(back)
    const x=Math.round((p.x+.5)*n-.5),y=Math.round((p.y+.5)*n-.5)
    if(x<0||y<0||x>=n||y>=n)continue
    const d=(p.z-inner[y*n+x])*unit
    if(d>push&&d<=limit)push=d
  }
  return push
}
// 팔보다 바깥에 있는 몸의 꼭짓점. 좌표는 관절을 움직이기 전 자리다.
function outside(actor,x){
  const list=[],p=new T.Vector3()
  const visit=(node,matrix)=>{
    const position=node.geometry?.attributes.position
    if(position)for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(matrix)
      if(p.x>x)list.push(p.x,p.y,p.z)
    }
    // 이미 붙인 무기는 몸이 아니다. updateMatrix를 부르면 맞춰 둔 각도도 사라진다.
    for(const child of node.children){if(child.userData.gear)continue;child.updateMatrix();visit(child,matrix.clone().multiply(child.matrix))}
  }
  for(const piece of actor.body.children[0].children)visit(piece,new T.Matrix4())
  return list
}
async function image(blob){
  const img=new Image(),url=URL.createObjectURL(blob)
  try{img.src=url;await img.decode();return img}finally{URL.revokeObjectURL(url)}
}
function material(photo){
  const tex=new T.Texture(photo)
  tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true
  return new T.MeshBasicMaterial({map:tex})
}
export async function equipment(actor,item){
  const keys=item.type==='sheath'?['root','chest']:item.type==='shield'?['foreL','armL','handL']:['handR','foreR','armR']
  const id=keys.find(k=>actor.mounts.has(k))
  if(!id)throw Error('붙일 팔을 찾지 못했습니다. 관절 고치기에서 팔을 확인하세요.')
  if(item.builtin){
    const mesh=model(item)
    mesh.matrixAutoUpdate=false;mesh.userData.gear=true
    return {mesh,item,id,adjust(){},attach(){actor.mounts.get(id).add(mesh)},dispose(){
      mesh.removeFromParent()
      mesh.traverse(child=>{if(child.isMesh){child.geometry.dispose();child.material.dispose()}})
    }}
  }
  const [front,back]=await Promise.all([image(item.side),item.back?image(item.back):null])
  const {uv,indices,cap}=item.mesh,shape=new T.BufferAttribute(raise(item.mesh,item.adjust.bulge),3),geometry=new T.BufferGeometry()
  geometry.setAttribute('position',shape)
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
  geometry.setIndex(new T.BufferAttribute(indices,1))
  geometry.addGroup(0,cap,0);geometry.addGroup(cap,cap,back?1:0)
  geometry.addGroup(cap*2,indices.length-cap*2,0)
  const materials=[material(front)]
  if(back)materials.push(material(back))
  const mesh=new T.Mesh(geometry,materials)
  mesh.matrixAutoUpdate=false;mesh.userData.gear=true
  const body=item.type==='shield'?outside(actor,actor.rig.pins[id][0]):null
  let bulge=item.adjust.bulge
  function adjust(aim=0){
    if(item.type==='sheath')return
    if(item.adjust.bulge!==bulge){bulge=item.adjust.bulge;shape.array.set(raise(item.mesh,bulge));shape.needsUpdate=true;geometry.computeBoundingSphere()}
    mesh.matrix.copy(mountTransform(aim?{...item,adjust:aimed(item.adjust,aim)}:item,actor.rig,id))
    if(body){const h=actor.rig.height,push=clearance(body,item.mesh,bulge,mesh.matrix,.07*h);if(push)mesh.matrix.elements[12]+=push+.003*h}
    mesh.matrixWorldNeedsUpdate=true}
  adjust()
  // 걷거나 찰 때 팔이 흔들려도 화면에서 맞춘 총 각도를 거의 지키고, 겨눌 때는 총구를 앞에 둔다.
  // 손목이 꺾이지 않도록 손 안에서 총을 돌린다.
  function point(m,amount,view){
    adjust(amount)
    const pin=new T.Vector3(...actor.rig.pins[id]),hand=new T.Quaternion().setFromRotationMatrix(m[id])
    const goal=hand.clone().slerp(new T.Quaternion(),.85).slerp(view,amount)
    const spin=new T.Matrix4().makeRotationFromQuaternion(hand.invert().multiply(goal))
    spin.setPosition(pin.clone().sub(pin.clone().applyMatrix4(spin)))
    mesh.matrix.premultiply(spin)
  }
  // 총 사진의 앞쪽 끝. 탄이 여기서 나온다.
  function muzzle(){
    const {position}=item.mesh,sign=item.adjust.flip?-1:1
    let far=-Infinity,y=0,n=0
    for(let i=0;i<position.length;i+=3)far=Math.max(far,sign*position[i])
    for(let i=0;i<position.length;i+=3)if(sign*position[i]>far-.03){y+=position[i+1];n++}
    mesh.updateWorldMatrix(true,false)
    return new T.Vector3(sign*far,y/n,0).applyMatrix4(mesh.matrixWorld)
  }
  return {front,mesh,item,id,adjust,point,muzzle,attach(){actor.mounts.get(id).add(mesh)},dispose(){
    mesh.removeFromParent();geometry.dispose()
    for(const m of materials){m.map.dispose();m.dispose()}
  }}
}
