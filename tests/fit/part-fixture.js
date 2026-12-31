import * as T from '../../dist/t.js'
import {camera} from '../../dist/v2/auto9/orbit.js'
import {lens} from '../../dist/v2/auto9/lens.js'
import {silhouette} from '../../dist/v2/auto9/check.js'
import {defaults,shapedRobot} from '../../dist/v2/fit/shape.js'
import {prepareContacts} from '../../dist/v2/rig-trial/contacts.js'
import {neckMesh,installShapes} from '../../dist/v2/fit/shape-parts.js'
import {specimens} from './synthetic.js'
import {sampleRobot} from './color-scene.js'

const training=['base','horn','antenna','wide','round','box']
const testing=['base','horn','antenna','wide','round','box','base','box','antenna','horn','round','wide']
const room={width:512,height:512}
const focal=lens(room.width,room.height,32)

function add(group,geometry,color,x,y,z){
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.54,metalness:.36}))
  mesh.position.set(x,y,z)
  group.add(mesh)
  return mesh
}
const block=(group,color,x,y,z,w,h,d)=>add(group,new T.BoxGeometry(w,h,d),color,x,y,z)

export function specimen(index,evaluation,project='all'){
  const base=sampleRobot({index,evaluation})
  const {parts}=base
  const name=(evaluation?testing:training)[index]
  const color=evaluation?0xb33e32:0x214eaa
  const h=parts.head
  if(name!=='base'){
    for(const mesh of h.children.filter(mesh=>!neckMesh(mesh)))h.remove(mesh)
    const scale=base.truth.head
    block(h,color,0,.096*scale,0,.19*scale,.1*scale,.19*scale)
    if(name==='round'){
      add(h,new T.IcosahedronGeometry(.17*scale,2),color,0,.235*scale,0).scale.set(1,1,1.1)
    }else{
      const wide=name==='wide'
      block(h,color,0,.215*scale,.015*scale,(wide?.49:.30)*scale,.25*scale,(name==='box'?.37:.28)*scale)
      if(name==='horn'){
        for(const sign of [-1,1]){
          const horn=add(h,new T.ConeGeometry(.064*scale,.205*scale,6),0xf4d275,sign*.105*scale,.408*scale,0)
          horn.rotation.z=-sign*.24
        }
      }
      if(name==='antenna'){
        const sign=evaluation?-1:1
        add(h,new T.CylinderGeometry(.015*scale,.026*scale,.25*scale,8),0xf4d275,sign*.10*scale,.42*scale,0).rotation.z=-sign*.13
      }
    }
  }

  const packs=evaluation?['base','pods','none','small','tall','pods','base','small','tall','none','pods','small']:
    ['base','small','tall','pods','none','small']
  const packName=project==='head'?'base':packs[index]
  const wing=project==='head'||name==='base'||(evaluation?index%3===1:index%2===1)
  if(!wing){parts.wingL.clear();parts.wingR.clear()}
  const pack=parts.pack
  if(packName!=='base')pack.clear()
  if(packName!=='base'&&packName!=='none'){
    const color=evaluation?0x284a6b:0xc9903a
    block(pack,color,0,-.012,-.105,.23,.27,.22)
    if(packName==='small'){
      block(pack,color,0,-.026,-.215,.19,.18,.092)
    }else if(packName==='pods'){
      for(const sign of [-1,1]){
        const mesh=add(pack,new T.CylinderGeometry(.092,.116,.43,8),color,sign*.125,-.028,-.255)
        mesh.rotation.z=sign*.10
      }
    }else{
      block(pack,color,0,.14,-.215,.184,.45,.21)
      block(pack,color,0,.352,-.226,.131,.14,.14)
    }
  }
  const weaponName=(evaluation?['none','rifle','blade','short','none','rifle','none','short','rifle','none','blade','rifle']:
    ['none','rifle','blade','short','none','none'])[index]
  let weapon=null
  if(project==='weapons'&&weaponName!=='none'){
    const side=(index%2?'handR':'handL')
    const group=parts[side],x=side==='handR'?.011:-.011
    const bits=[]
    bits.push(block(group,0x899ebc,x,-.082,.093,.079,.088,.169))
    if(weaponName==='blade'){
      bits.push(block(group,0xbacbd7,x,-.079,.288,.05,.09,.33))
      const tip=add(group,new T.ConeGeometry(.047,.16,4),0xbacbd7,x,-.079,.502)
      tip.scale.z=.6
      tip.rotation.x=Math.PI/2
      bits.push(tip)
    }else{
      const long=weaponName==='rifle'
      bits.push(block(group,0x364756,x,-.056,long?.28:.157,.105,.111,long?.31:.13))
      const barrel=add(group,new T.CylinderGeometry(long?.026:.033,long?.026:.033,long?.27:.08,8),
        0x2c3540,x,-.045,long?.51:.25)
      barrel.rotation.x=Math.PI/2
      bits.push(barrel)
    }
    for(const mesh of bits)mesh.name='fixture-weapon'
    weapon={side,name:weaponName}
  }
  return {...base,name,head:name,pack:packName,wing,weapon}
}

export function geometry(parts,part='all',onlyVisible=false,weaponOnly=false){
  const g=new T.BufferGeometry(),buffer=[],v=new T.Vector3()
  for(const [id,group] of Object.entries(parts)){
    group.updateMatrixWorld(true)
    for(const mesh of group.children){
      if(part!=='all'&&(part!==id||part==='head'&&neckMesh(mesh)))continue
      if(onlyVisible&&!mesh.visible)continue
      if(weaponOnly&&mesh.name!=='fixture-weapon'&&!mesh.userData.plate?.startsWith('shape-hand'))continue
      const {index,attributes:{position}}=mesh.geometry
      for(let i=0;i<(index?.count??position.count);i++){
        v.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld)
        buffer.push(...v.multiplyScalar(.5))
      }
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(buffer,3))
  return g
}

export function cameras(index,held=false){
  return Array.from({length:held?10:9},(_,i)=>{
    const a=i+index*9
    const yaw=held?-(i+.5)*Math.PI/4:i===8?0:-i*Math.PI/4+.012*Math.sin(a)
    const pitch=held?(i>=8?.64:.13):i===8?Math.PI/2:.19+.02*Math.cos(a)
    const params=[0,.04,Math.log(.52+.009*Math.cos(a)),yaw,pitch,0]
    return {...room,focal,...camera(params,focal,room.width,room.height)}
  })
}

export function exact(index,evaluation,project){
  const robot=specimen(index,evaluation,project),g=geometry(robot.parts)
  const views=cameras(index).map(view=>({...view,mask:silhouette(g,view)}))
  return {robot,views}
}

export function measure(robot,index,values,shapes,kind){
  if(!['head','pack','weapon'].includes(kind))return null
  const id=kind==='weapon'?robot.weapon?.side:kind
  if(!id)return null
  const stock=shapedRobot(values)
  const baseline=geometry(stock.parts,id,true,kind==='weapon')
  installShapes(stock.parts,shapes)
  const candidate=geometry(stock.parts,id,true,kind==='weapon')
  const truth=geometry(robot.parts,id,true,kind==='weapon')
  const compare=(a,b)=>{
    let intersection=0,union=0
    for(const view of cameras(index,true)){
      const x=silhouette(a,view),y=silhouette(b,view)
      for(let i=0;i<x.length;i++){intersection+=x[i]&y[i];union+=x[i]|y[i]}
    }
    return union?intersection/union:1
  }
  return {base:compare(baseline,truth),iou:compare(candidate,truth)}
}

// 목과 머리, 등과 백팩은 각각 같은 강체 변환을 쓴다.
// 결합 자세에서 교차한 표면은 네 동작에서도 함께 이동한다.
export function attachment(parts,id,shape){
  const parent=id==='head'?parts.head:id==='pack'?parts.chest:parts[id]
  const joint=parent.children.filter(mesh=>id==='head'?neckMesh(mesh):
    mesh.name===(id==='pack'?'spine':'hand'))
  const position=[]
  const point=new T.Vector3()
  parent.updateMatrixWorld(true)
  for(const mesh of joint){
    const {index,attributes:{position:vertices}}=mesh.geometry
    for(let i=0;i<(index?.count??vertices.count);i++){
      point.fromBufferAttribute(vertices,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld)
      position.push(...point)
    }
  }
  const probe=[]
  for(const i of shape.indices)for(let axis=0;axis<3;axis++)probe.push(shape.positions[i*3+axis]+shape.pin[axis])
  const identity=new T.Matrix4().elements
  return prepareContacts([{id:'joint',position},{id:'shape',position:probe}])({joint:identity,shape:identity}).length>0
}
