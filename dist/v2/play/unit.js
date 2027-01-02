import * as T from '../../t.js'
import {jointMeshes} from '../artic/pieces.js'
import {partition} from '../rig-trial/partition.js'
import {finishKnees} from './knees.js'
import {pose as combatPose} from './pose.js'
import {bodyHeight} from './match.js'
import {openAngles,applyAngles} from '../artic/gaze.js'
import {withBack} from '../back/turn.js'

function decode(bytes){
  const raw=atob(bytes),arr=new Uint8Array(raw.length)
  for(let i=0;i<arr.length;i++)arr[i]=raw.charCodeAt(i)
  return arr
}
// 사진 조각으로 묶인 새 텍스처는 작게 보일 때 반짝이지 않도록 축소본을 쓴다.
// 저장한 기체 파일은 삼각형마다 떨어진 칸을 쓰므로 축소본을 만들면 색이 섞인다.
function painted(image,pieces,angles){
  const tex=new T.Texture(image)
  tex.colorSpace=T.SRGBColorSpace;tex.flipY=false;tex.generateMipmaps=pieces
  tex.magFilter=T.LinearFilter;tex.minFilter=pieces?T.LinearMipmapLinearFilter:T.LinearFilter;tex.anisotropy=pieces?4:1;tex.needsUpdate=true
  const mat=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide})
  // Use a covered UV sample for the MSAA edges of small triangle tiles.
  const atEdge=s=>s.replace('varying vec2 vMapUv;', 'centroid varying vec2 vMapUv;')
  mat.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <uv_pars_vertex>',atEdge(T.ShaderChunk.uv_pars_vertex))
    s.fragmentShader=s.fragmentShader.replace('#include <uv_pars_fragment>',atEdge(T.ShaderChunk.uv_pars_fragment))
      .replace('#include <opaque_fragment>','if(!gl_FrontFacing) outgoingLight=vec3(.037,.046,.054);\n#include <opaque_fragment>')
    if(angles)applyAngles(s,angles)
  }
  // disposeBody가 material.map만 지우므로 사진 모음도 함께 지운다.
  if(angles)mat.addEventListener('dispose',()=>angles.dispose())
  return mat
}
async function unpack({map,mesh,atlas}){
  const src=new Blob([decode(mesh)]).stream().pipeThrough(new DecompressionStream('gzip'))
  return {labels:decode(map),packed:new Float32Array(await new Response(src).arrayBuffer()),src:'data:image/webp;base64,'+atlas}
}
// Take a saved file's encoded blocks, or the live buffers and texture blob of
// the joint review. The review passes its own solver so both screens agree.
export async function unit(data,pose=combatPose){
  const {rig}=data
  const {labels,packed,src}=data.packed?{...data,src:URL.createObjectURL(data.texture)}:await unpack(data)
  const img=new Image()
  img.src=src
  try{await img.decode()}finally{if(data.packed)URL.revokeObjectURL(src)}
  if(data.packed){
    // 방향별 사진을 열지 못해도 구운 색으로 전투한다.
    const angles=data.angles?.sight.length===labels.length?await openAngles(data.angles).catch(()=>null):null
    const paint=painted(img,true,angles)
    // 뒤쪽 사진으로 만든 머리가 몸과 맞지 않으면 몸 사진의 머리로 전투한다.
    if(data.rear)try{
      return Object.assign(withBack(data,img,paint,angles?.sight,pieces=>articulatedUnit(rig,pieces,pose)),{haste:angles?.haste})
    }catch(error){console.warn('뒷머리를 붙이지 못했습니다.',error)}
    const {pieces,extras}=jointMeshes(packed,labels,rig,img,paint,data.manual,angles?.sight)
    // 복사하면 나중에 붙인 베기 동작이 apply에 전해지지 않는다.
    return Object.assign(articulatedUnit(rig,pieces.concat(extras),pose),{haste:angles?.haste})
  }
  // 저장 기체는 작성자가 정한 삼각형과 전용 무릎 덮개를 그대로 사용한다.
  const parts=partition(packed,labels,rig.keys)
  const shells=finishKnees(parts,rig,img)
  if(shells.length!==2)throw Error('양 무릎의 절단 경계가 필요합니다.')
  const paint=painted(img,!!data.packed)
  const joint=new T.MeshStandardMaterial({color:0x46525c,roughness:.82,metalness:.14})
  const pieces=[]
  for(const {id,position,normal,uv} of parts){
    const g=new T.BufferGeometry()
    for(const [name,arr] of Object.entries({position,normal,uv}))
      g.setAttribute(name,new T.BufferAttribute(arr,name==='uv'?2:3))
    pieces.push({id,mesh:new T.Mesh(g,paint)})
  }
  for(const [id,size] of Object.entries(rig.covers)){
    if(id.startsWith('shin'))continue
    const g=new T.IcosahedronGeometry(1,0)
    g.scale(...size);g.translate(...rig.pins[id])
    pieces.push({id,mesh:new T.Mesh(g,joint)})
  }
  pieces.push(...shells)
  return articulatedUnit(rig,pieces,pose)
}

function articulatedUnit(rig,pieces,pose){
  const body=new T.Group(),socket=new T.Group()
  body.add(socket);body.scale.setScalar(bodyHeight/rig.height);socket.position.y=-rig.ground
  const mounts=new Map()
  let triangles=0
  for(const {id,mesh} of pieces){
    mesh.matrixAutoUpdate=false
    socket.add(mesh)
    if(!mounts.has(id))mounts.set(id,mesh)
    mesh.traverse(child=>{
      if(!child.isMesh)return
      const g=child.geometry
      triangles+=(g.index?.count??g.attributes.position.count)/3
    })
  }
  // Rotate about each bind pin during brief changes of locomotion mode.
  // The vertices of individual armour plates never interpolate independently.
  const prev={},q1=new T.Quaternion(),q2=new T.Quaternion(),pivot=new T.Vector3(),point=new T.Vector3()
  let lastMode='',fade=0
  function apply(mode,t,dt=1){
    const melee=actor.ready?.melee
    const strike=actor.weapon&&(mode==='punch'||melee?.move==='draw'||melee?.move==='sheathe')
    const {matrices}=pose(rig,strike?'idle':mode,strike?0:t)
    if(mode==='punch')actor.slash?.(rig,t,matrices)
    actor.brace?.(actor,matrices)
    // 전용 동작은 자체 준비와 회수를 쓴다. 손잡이 전달 중에는 이전 자세를 섞지 않는다.
    if(actor.weapon){
      fade=0
      actor.blade.apply(matrices,melee??(strike?{move:'attack',age:t*actor.weapon.duration}:null),mode,t)
    }else if(lastMode&&lastMode!==mode){
      fade=1
      for(const {id,mesh} of pieces)prev[id]=mesh.matrix.clone()
    }
    lastMode=mode
    fade=Math.max(0,fade-dt/.088)
    for(const {id,mesh} of pieces){
      const target=matrices[id],m=mesh.matrix
      if(!fade)m.copy(target)
      else{
        pivot.fromArray(rig.pins[id]||rig.pins['arm'+id.at(-1)])
        point.copy(pivot).applyMatrix4(target).lerp(pivot.clone().applyMatrix4(prev[id]),fade)
        q1.setFromRotationMatrix(target);q2.setFromRotationMatrix(prev[id])
        m.makeRotationFromQuaternion(q1.slerp(q2,fade))
        m.setPosition(point.sub(pivot.applyMatrix4(m)))
      }
      mesh.matrixWorldNeedsUpdate=true
    }
    if(!actor.weapon)actor.blade?.apply(matrices,null,mode,t)
  }
  const actor={body,apply,triangles,rig,mounts}
  return actor
}

export function baseUnit({rig,parts}){
  const pieces=[]
  for(const [id,part] of Object.entries(parts)){
    if(!part.children.length)continue
    // The pose supplies a bind-space delta; keep the pin-local geometry one
    // level below it so changing a part's proportions can use its own origin.
    const mesh=new T.Group()
    mesh.add(part)
    pieces.push({id,mesh})
  }
  return articulatedUnit(rig,pieces,combatPose)
}
