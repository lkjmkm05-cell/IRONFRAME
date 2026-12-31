import * as T from '../../t.js'
import {jointMeshes} from './pieces.js'
import {pose} from './motion.js'

function material(image,mips){
  const tex=new T.Texture(image)
  tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=mips
  tex.magFilter=T.LinearFilter;tex.minFilter=mips?T.LinearMipmapLinearFilter:T.LinearFilter;tex.anisotropy=mips?4:1;tex.needsUpdate=true
  const mat=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide})
  const centroid=src=>src.replace('varying vec2 vMapUv;', 'centroid varying vec2 vMapUv;')
  mat.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <uv_pars_vertex>',centroid(T.ShaderChunk.uv_pars_vertex))
    s.fragmentShader=s.fragmentShader.replace('#include <uv_pars_fragment>',centroid(T.ShaderChunk.uv_pars_fragment))
      .replace('#include <opaque_fragment>','if(!gl_FrontFacing) outgoingLight=vec3(.07,.085,.1);\n#include <opaque_fragment>')
  }
  return mat
}
export function body(scene,packed,rig,image,mips=false){
  const n=packed.length/8,keys=rig.keys
  const photo=material(image,mips),map=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const palette=keys.map((k,i)=>new T.Color().setHSL((i*.618034)%1,.66,.53))
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(packed.subarray(0,n*3),3))
  geometry.setAttribute('normal',new T.BufferAttribute(packed.subarray(n*3,n*6),3))
  geometry.setAttribute('uv',new T.BufferAttribute(packed.subarray(n*6),2))
  const rgb=new T.BufferAttribute(new Float32Array(3*n),3)
  geometry.setAttribute('color',rgb)
  const bind=new T.Mesh(geometry,photo)
  scene.add(bind)
  const pieces=[],extras=[]
  function colorFace(i,id){
    const c=palette[id]
    for(let j=3*i;j<3*i+3;j++)rgb.setXYZ(j,c.r,c.g,c.b)
    rgb.needsUpdate=true
  }
  // 붓과 ID 렌더링은 원본을 유지한다. 동작에 쓰는 조각만 다시 만든다.
  function clear(){
    const materials=new Set()
    for(const {mesh} of [...pieces,...extras]){
      scene.remove(mesh)
      mesh.geometry.dispose()
      if(mesh.material!==photo&&mesh.material!==map)materials.add(mesh.material)
    }
    for(const m of materials)m.dispose()
    pieces.length=extras.length=0
  }
  function rebuild(labels,manual){
    const next=jointMeshes(packed,labels,rig,image,photo,manual)
    clear()
    labels.forEach((k,i)=>colorFace(i,k))
    pieces.push(...next.pieces)
    extras.push(...next.extras)
    for(const {id,mesh} of pieces){
      const color=palette[keys.indexOf(id)],g=mesh.geometry
      const a=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
      for(let i=0;i<a.count;i++)a.setXYZ(i,color.r,color.g,color.b)
      g.setAttribute('color',a)
    }
    let triangles=0
    for(const {mesh} of [...pieces,...extras]){
      mesh.matrixAutoUpdate=false
      scene.add(mesh)
      triangles+=mesh.geometry.attributes.position.count/3
    }
    return triangles
  }
  function draw(mode,phase,parts,caps){
    bind.visible=!mode
    bind.material=parts?map:photo
    const state=mode&&pose(rig,mode,phase)
    for(const list of [pieces,extras])for(const {id,mesh} of list){
      mesh.visible=!!mode&&(list===pieces||caps)
      if(!mesh.visible)continue
      if(list===pieces)mesh.material=bind.material
      mesh.matrix.copy(state.matrices[id])
      mesh.matrixWorldNeedsUpdate=true
    }
    return state
  }
  function exteriorCount(){
    return pieces.reduce((sum,{mesh})=>sum+mesh.geometry.attributes.position.count/3,0)
  }
  function dispose(){
    clear()
    scene.remove(bind)
    geometry.dispose();photo.map.dispose();photo.dispose();map.dispose()
  }
  return {draw,rebuild,bind,colorFace,palette,dispose,exteriorCount}
}
