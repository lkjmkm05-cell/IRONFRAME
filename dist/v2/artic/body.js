import * as T from '../../t.js'
import {finishKnees} from '../play/knees.js'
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
  const fill=new T.MeshStandardMaterial({color:0x677986,roughness:.7,metalness:.1})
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
  // Keep original face numbers in edit mode. Motion pieces reference the
  // same GPU attributes, so re-binding changes only index buffers and caps.
  function rebuild(labels){
    for(const {mesh} of [...extras,...pieces]){
      scene.remove(mesh)
      if(mesh.material!==fill&&mesh.material!==map&&mesh.material!==photo)mesh.material.dispose()
      // Keep shared GPU buffers alive for the bind mesh and ID pass.
      for(const [key,a] of Object.entries(geometry.attributes)){
        if(mesh.geometry.attributes[key]===a)mesh.geometry.deleteAttribute(key)
      }
      mesh.geometry.dispose()
    }
    extras.length=0;pieces.length=0
    const bins=keys.map(()=>[])
    labels.forEach((k,i)=>{
      bins[k].push(3*i,3*i+1,3*i+2)
      colorFace(i,k)
    })
    const legs=[]
    bins.forEach((indices,k)=>{
      if(!indices.length)return
      const id=keys[k],g=new T.BufferGeometry()
      for(const [key,a] of Object.entries(geometry.attributes))g.setAttribute(key,a)
      g.setIndex(indices)
      pieces.push({id,mesh:new T.Mesh(g,photo)})
      if(/^(shin|thigh)/.test(id)){
        const position=new Float32Array(3*indices.length),uv=new Float32Array(2*indices.length)
        indices.forEach((v,i)=>{
          position.set(packed.subarray(3*v,3*v+3),3*i)
          uv.set(packed.subarray(n*6+v*2,n*6+v*2+2),2*i)
        })
        legs.push({id,position,uv})
      }
    })
    for(const [id,size] of Object.entries(rig.covers)){
      const g=new T.IcosahedronGeometry(1,0)
      g.scale(...size);g.translate(...rig.pins[id])
      extras.push({id,mesh:new T.Mesh(g,fill)})
    }
    // A stray brush mark far from the knee must not stretch the socket.
    for(const entry of finishKnees(legs,rig,image)){
      const g=entry.mesh.geometry
      g.computeBoundingSphere()
      if(g.boundingSphere.radius<rig.cuts[entry.id.at(-1)].legWidth*1.6)extras.push(entry)
      else {g.dispose();entry.mesh.material.dispose()}
    }
    for(const {mesh} of [...pieces,...extras]){
      mesh.matrixAutoUpdate=false
      scene.add(mesh)
    }
    return n/3+extras.reduce((s,e)=>s+e.mesh.geometry.attributes.position.count/3,0)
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
  return {draw,rebuild,bind,colorFace,palette}
}
