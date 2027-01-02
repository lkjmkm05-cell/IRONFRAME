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
  const photo=material(image,mips),map=new T.MeshBasicMaterial({map:photo.map,vertexColors:true,side:T.DoubleSide})
  // 파츠 색 아래로 사진이 비치게 한다. solid가 1이면 파츠 색만 보인다.
  const solid={value:1}
  map.onBeforeCompile=s=>{
    s.uniforms.solid=solid
    s.fragmentShader=s.fragmentShader.replace('void main() {','uniform float solid;\nvoid main() {')
      .replace('#include <color_fragment>',`vec3 shot=diffuseColor.rgb;
        float shade=.35+1.1*sqrt(dot(shot,vec3(.2126,.7152,.0722)));
        diffuseColor.rgb=mix(mix(shot,vColor.rgb*shade,.62),vColor.rgb,solid);`)
  }
  // 색상이 비슷해지는 여덟 번째부터는 밝기를 바꿔 구별한다.
  const palette=keys.map((k,i)=>new T.Color().setHSL((i*.618034)%1,.66,[.53,.72,.38][(i>>3)%3]))
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(packed.subarray(0,n*3),3))
  geometry.setAttribute('normal',new T.BufferAttribute(packed.subarray(n*3,n*6),3))
  geometry.setAttribute('uv',new T.BufferAttribute(packed.subarray(n*6),2))
  const rgb=new T.BufferAttribute(new Float32Array(3*n),3)
  geometry.setAttribute('color',rgb)
  const bind=new T.Mesh(geometry,photo)
  scene.add(bind)
  const pieces=[],extras=[]
  // 하나를 강조하면 나머지는 어둡게 한다.
  let focus=null
  const dim=palette.map(c=>c.clone().lerp(new T.Color(.1,.13,.16),.8))
  function colorFace(i,id){
    const c=(focus===null||focus===id?palette:dim)[id]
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
  function paint(labels,only=null){focus=only;labels.forEach((k,i)=>colorFace(i,k))}
  function draw(mode,phase,parts,caps,clear=1){
    solid.value=clear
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
  return {draw,rebuild,paint,bind,colorFace,palette,dispose,exteriorCount}
}
