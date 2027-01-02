import * as T from '../../t.js'
import {meleePose,weapons} from './melee.js'

const V=(...p)=>new T.Vector3(...p)
const plane=new T.Quaternion().setFromAxisAngle(V(0,1,0),-Math.PI/2)
export function coordinates(item,h){
  const {u,v,flip,turn,scale,edgeU=flip?.76:.24,edgeV=.5}=item.adjust
  const {w,h:height}=item.mesh.box,l=Math.max(w,height)
  const size=h*scale*(item.type==='sheath'&&item.builtin?.59:item.type==='sheath'?.46:item.builtin?(item.kind==='saber'?.65:.78):.48)
  const stretch=V(flip?-size:size,turn?-size:size,size)
  const point=(x,y)=>V((x-.5)*w/l,(.5-y)*height/l,0)
  const pin=point(u,v),edge=point(edgeU,edgeV)
  const offset=edge.clone().sub(pin).multiply(stretch).applyQuaternion(plane)
  const handle=(flip?1-u:u)*size*w/l
  const gap=Math.min(.108*h,handle*.80)
  return {pin,edge,stretch,offset,gap,edgeLength:size*(.5-(flip?-1:1)*edge.x)}
}
// 같은 사진의 손잡이 부분만 남긴다. 삼각형이 경계에 걸쳐도 픽셀 단위로 자른다.
function clip(mesh){
  const cut={value:new T.Vector2(1,2)}
  mesh.traverse(child=>{
    if(!child.isMesh)return
    for(const mat of [].concat(child.material)){
      mat.onBeforeCompile=s=>{
        s.uniforms.cut=cut
        s.vertexShader='varying float along;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n along=position.x;')
        s.fragmentShader='varying float along; uniform vec2 cut;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n if(along*cut.x>cut.y) discard;')
      }
      mat.needsUpdate=true
    }
  })
  return cut
}
export function place({mesh,id},m,at,q,{pin,stretch}){
  const matrix=new T.Matrix4().compose(at,q.clone().multiply(plane),stretch)
  matrix.multiply(new T.Matrix4().makeTranslation(-pin.x,-pin.y,-pin.z))
  mesh.matrix.copy(m[id]).invert().multiply(matrix)
  mesh.matrixWorldNeedsUpdate=true
  return matrix
}

// 기체 좌표의 실제 끝점과 안쪽 점을 이은 얇은 띠. 정지 중에는 표본을 추가하지 않는다.
export function ribbon(socket,color=0xabf5ff){
  const n=14,buffer=new T.BufferAttribute(new Float32Array(6*n),3)
  const g=new T.BufferGeometry(),indices=[]
  for(let i=2;i<2*n;i+=2)indices.push(i-2,i-1,i,i-1,i+1,i)
  g.setIndex(indices);g.setAttribute('position',buffer)
  const material=new T.MeshBasicMaterial({color,transparent:true,opacity:.46,depthWrite:false,side:T.DoubleSide})
  const strip=new T.Mesh(g,material),samples=[]
  strip.frustumCulled=false;strip.visible=false;strip.userData.gear=true;socket.add(strip)
  return {update(t,tip,grip){
    if(t==null||t<samples.at(-1)?.t)samples.length=0
    if(t!=null&&t!==samples.at(-1)?.t)samples.push({t,tip,grip})
    while(samples.length>n||samples[0]?.t<t-.095)samples.shift()
    strip.visible=samples.length>1
    if(!strip.visible)return
    samples.forEach(({tip,grip},i)=>{
      buffer.setXYZ(i*2,...tip)
      buffer.setXYZ(i*2+1,...tip.clone().lerp(grip,.24*i/(samples.length-1)))
    })
    buffer.needsUpdate=true;g.setDrawRange(0,(samples.length-1)*6)
  },dispose(){strip.removeFromParent();material.dispose();g.dispose()}}
}
export function endPoint(item){
  if(item.builtin)return V(.5,item.kind==='saber'?0:.046,0)
  const {position}=item.mesh,sign=item.adjust.flip?-1:1
  let index=0
  for(let i=3;i<position.length;i+=3)if(sign*position[i]>sign*position[index])index=i
  return V(position[index],position[index+1],0)
}

export function equipBlade(actor,right,scabbard){
  actor.blade?.dispose()
  actor.blade=null;actor.weapon=null;actor.sheath=false
  if(scabbard)scabbard.mesh.visible=false
  if(right?.item.type!=='blade')return
  const {mesh,item}=right,weapon=actor.weapon=weapons[item.kind]
  const sheath=actor.sheath=!!(scabbard&&weapon?.draw)
  if(sheath)scabbard.mesh.visible=true
  const cut=right.cut??=clip(mesh),trail=weapon&&!weapon.trail?null:ribbon(actor.body.children[0],weapon?.trail)
  let tip=endPoint(item),flipped=item.adjust.flip
  cut.value.set(1,2)
  right.adjust()
  actor.blade={dispose(){trail?.dispose()},apply(m,state,mode,t){
    if(flipped!==item.adjust.flip){flipped=item.adjust.flip;tip=endPoint(item)}
    if(!weapon){
      const matrix=mesh.parent.matrix.clone().multiply(mesh.matrix)
      const grip=coordinates(item,actor.rig.height).pin.applyMatrix4(matrix)
      trail.update(mode==='punch'&&t>.26&&t<.7?t*.42:null,tip.clone().applyMatrix4(matrix),grip)
      return
    }
    const H=actor.rig.height,coords=coordinates(item,H)
    const {offset,edge,gap}=coords
    const palm=side=>V(side==='R'?-.0055:.0055,-.042,.0165).multiplyScalar(H)
    const bladeTip=tip.clone().sub(coords.pin).multiply(coords.stretch).applyQuaternion(plane)
    const pose=meleePose(actor.rig,m,weapon,state??{move:sheath?'stowed':'ready'},
      {offset,edgeLength:coords.edgeLength,gap,palm,mode,tip:bladeTip,
        blocking:mode!=='punch'&&actor.ready?.block>0,angle:item.adjust.angle,sheath:sheath&&scabbard.item.adjust})
    const {open,blade,grip,mouth,caseRotation}=pose
    const matrix=place(right,m,grip,blade,coords)
    if(trail){
      const t=state?.age
      const cutting=state?.move==='attack'&&t>=weapon.impact-.07&&t<=weapon.impact+.12
      trail.update(cutting?t:null,tip.clone().applyMatrix4(matrix),grip)
    }
    if(sheath)place(scabbard,m,mouth,caseRotation,coordinates(scabbard.item,H))
    const sign=flipped?-1:1
    cut.value.set(sign,open===1?2:sign*edge.x+open*(.5-sign*edge.x))
    return pose
  }}
}
