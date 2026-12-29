// Bind-space rigid pieces. No mesh splitting or nearest-bone assignment at draw time.
import * as T from '../../t.js'
import {pose} from '../artic/motion.js'

export function templateBody(scene,model,image){
  const {rig}=model
  const texture=new T.Texture(image)
  texture.colorSpace=T.SRGBColorSpace
  texture.flipY=false
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.generateMipmaps=false
  texture.needsUpdate=true
  const photo=new T.MeshBasicMaterial({map:texture,side:T.DoubleSide})
  const reveal={value:false}
  // Unknown surfaces always carry hatching. The separate inspection view
  // also identifies extrapolated geometry and colours, including cut faces.
  photo.onBeforeCompile=shader=>{
    shader.uniforms.showFit=reveal
    const centroid=chunk=>chunk.replace('varying vec2 vMapUv;', 'centroid varying vec2 vMapUv;')
    shader.vertexShader=shader.vertexShader.replace('#include <uv_pars_vertex>',centroid(T.ShaderChunk.uv_pars_vertex))
    shader.fragmentShader=shader.fragmentShader.replace('#include <uv_pars_fragment>',centroid(T.ShaderChunk.uv_pars_fragment))
    shader.vertexShader='attribute float fitFlag; varying float quality;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nquality=fitFlag;')
    shader.fragmentShader='uniform bool showFit; varying float quality;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        if (quality>1.5) {
          float stripe=step(.73,fract((gl_FragCoord.x+gl_FragCoord.y)/8.));
          outgoingLight=mix(vec3(.11,.043,.033),vec3(.98,.18,.085),stripe);
          if(showFit) outgoingLight=vec3(1.,.055,.09);
        } else if(showFit && quality>.5) {
          outgoingLight=mix(outgoingLight,vec3(1.,.46,.012),.77);
        }
        #include <opaque_fragment>`)
  }
  const items=model.pieces.map(({id,position,uv,flag})=>{
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(position,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('fitFlag',new T.Float32BufferAttribute(flag,1))
    const mesh=new T.Mesh(geo,photo)
    const color=new T.Color().setHSL((rig.keys.indexOf(id)*.618034)%1,.66,.53)
    const flat=new T.MeshBasicMaterial({color,side:T.DoubleSide})
    mesh.name=id
    mesh.matrixAutoUpdate=false
    scene.add(mesh)
    return {id,mesh,flat}
  })
  function draw(mode,phase=0,parts=false,flag=false){
    const state=mode&&pose(rig,mode,phase)
    reveal.value=!!flag
    for(const {mesh,id,flat} of items){
      mesh.material=parts?flat:photo
      if(state)mesh.matrix.copy(state.matrices[id])
      else mesh.matrix.identity()
      mesh.matrixWorldNeedsUpdate=true
    }
    return state
  }
  function dispose(){
    for(const {mesh,flat} of items){
      scene.remove(mesh)
      mesh.geometry.dispose()
      flat.dispose()
    }
    photo.dispose()
    texture.dispose()
  }
  return {draw,dispose}
}
