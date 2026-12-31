import * as T from '../../t.js'
export const neckMesh=mesh=>mesh.name==='neck'||mesh.name==='collar'

export const defaultShapeState={head:'기본',pack:'기본',wing:'기본',weapon:'없음'}
export const shapeLabels={head:'머리',pack:'백팩',wing:'날개',weapon:'무기'}

export function shapeState(result,selected=true){
  if(!selected)return {...defaultShapeState}
  return {...defaultShapeState,...Object.fromEntries(Object.entries(result??{}).map(([key,value])=>[key,value.state]))}
}

function particle(name,closed,open){
  return (name.charCodeAt(name.length-1)-0xac00)%28?closed:open
}

export function shapeStatus(result,selected){
  const state=shapeState(result,selected)
  const changed=Object.keys(state).filter(key=>state[key]==='사진 모양').map(key=>shapeLabels[key])
  const hidden=Object.keys(state).filter(key=>key!=='weapon'&&state[key]==='없음').map(key=>shapeLabels[key])
  const say=(names,next)=>names.length?names.slice(0,-1).map(name=>name+particle(name,'과','와')).concat(
    names.at(-1)+particle(names.at(-1),'을','를')).join(' ')+' '+next:''
  return [say(changed,'사진 모양으로 바꿨습니다.'),say(hidden,'숨겼습니다.'),
    state.weapon==='없음'?'무기는 확인하지 못해 달지 않았습니다.':''].filter(Boolean).join(' ')
}

export function shapeGroups(shape,id){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(shape.positions,3))
  geometry.setIndex(new T.BufferAttribute(shape.indices,1))
  const {array:p}=geometry.attributes.position
  const triangles=Array.from({length:3},()=>[])
  const a=new T.Vector3(),b=new T.Vector3(),origin=new T.Vector3()
  for(let j=0;j<shape.indices.length;j+=3){
    const i=shape.indices[j],k=shape.indices[j+1],l=shape.indices[j+2]
    origin.fromArray(p,i*3)
    a.fromArray(p,k*3).sub(origin)
    b.fromArray(p,l*3).sub(origin)
    a.cross(b)
    const section=Math.abs(a.y)>Math.abs(a.x)+Math.abs(a.z)?2:a.z<0?1:0
    triangles[section].push(i,k,l)
  }
  const groups=triangles.flatMap((index,section)=>{
    if(!index.length)return []
    const meshGeometry=geometry.clone()
    meshGeometry.setIndex(index)
    meshGeometry.computeVertexNormals()
    const mat=new T.MeshStandardMaterial({metalness:.36,roughness:.54,flatShading:true,
      color:[0xc8d6d8,0x42617a,0x91a6ae][section]})
    const mesh=new T.Mesh(meshGeometry,mat)
    mesh.userData.plate='shape-'+id+':'+section
    return [mesh]
  })
  geometry.dispose()
  return groups
}

export function installShapes(parts,shapes){
  const changes=[]
  const colors={}
  for(const [kind,entry] of Object.entries(shapes??{})){
    if(entry.state==='기본')continue
    const ids=kind==='wing'?['wingL','wingR']:[entry.id??kind]
    for(const id of ids){
      const group=parts[id]
      if(!group)continue
      const original=kind==='weapon'?[]:group.children.filter(mesh=>id!=='head'||!neckMesh(mesh))
      const added=entry.positions?shapeGroups(entry,id):[]
      if(added.length)group.add(...added)
      Object.assign(colors,entry.colors)
      changes.push({original,added})
    }
  }
  function select(photo){
    for(const {original,added} of changes){
      for(const mesh of original)mesh.visible=!photo
      for(const mesh of added)mesh.visible=photo
    }
  }
  select(true)
  return {select,colors}
}
