import * as T from '../../t.js'
import { restore } from './restore.js'
import { renderBattle } from './battle.js'
import { align, overlap } from './session.js'

function webgl() {
  const canvas=new OffscreenCanvas(1,1)
  const context=canvas.getContext('webgl2',{alpha:true,antialias:false})
  if (!context) throw new Error('표시 · 브라우저 작업 스레드에서 WebGL 2를 사용할 수 없습니다.')
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true})
  renderer.setClearColor(0,0)
  return renderer
}

function sourceCamera(c) {
  const camera=new T.PerspectiveCamera(c.fov,c.width/c.height,c.near,c.far)
  camera.matrixWorld.fromArray(c.worldInverse).invert()
  camera.matrixWorld.decompose(camera.position,camera.quaternion,camera.scale)
  camera.updateMatrixWorld()
  return camera
}

function intermediate(bounds,yaw,elevation,width,height) {
  const radius=bounds.extent*2.55, a=elevation*Math.PI/180
  const center=new T.Vector3(...bounds.center)
  const camera=new T.OrthographicCamera(-radius/2,radius/2,radius*height/width/2,-radius*height/width/2,1,radius*10)
  camera.position.set(Math.sin(yaw)*Math.cos(a),Math.sin(a),Math.cos(yaw)*Math.cos(a))
    .multiplyScalar(radius*3).add(center)
  camera.lookAt(center)
  return camera
}

function render(renderer,model,camera,width,height) {
  const target=new T.WebGLRenderTarget(width,height)
  target.texture.colorSpace=T.SRGBColorSpace
  const raw=new Uint8Array(width*height*4)
  const previous=renderer.getRenderTarget()
  try {
    renderer.setRenderTarget(target)
    renderer.render(model,camera)
    renderer.readRenderTargetPixels(target,0,0,width,height,raw)
  } finally {
    renderer.setRenderTarget(previous)
    target.dispose()
  }
  const rgba=new Uint8ClampedArray(raw.length), row=width*4
  for (let j=0;j<height;j++) rgba.set(raw.subarray(j*row,(j+1)*row),(height-j-1)*row)
  return {width,height,rgba}
}

export function comparison() {
  let renderer, cameras, models=[], masks
  function clear() {
    for (const {model} of models) {
      model.geometry.dispose()
      model.material.map.dispose()
      model.material.dispose()
    }
    models=[]; cameras=null; masks=null
    renderer?.renderLists.dispose()
  }
  function build(photos, progress) {
    clear()
    const sets=[align(photos,9),align(photos,17)]
    renderer??=webgl()
    try {
      for (const set of sets) {
        const views=set.map((c,i)=>({...photos[i],...c}))
        models.push(restore(views,{bounds:models[0]?.bounds,progress:t=>progress(set.length,t)}))
      }
      cameras=sets[1]
      masks=photos.map(p=>p.mask)
      return {sets,models:models.map(({height,triangles,unknown,warnings})=>({height,triangles,unknown,warnings}))}
    } catch (e) { clear(); throw e }
  }
  function compare(index) {
    if (models.length!==2) throw new Error('복원 결과를 먼저 생성하세요.')
    if (renderer.getContext().isContextLost()) throw new Error('표시 · WebGL 연결이 끊겼습니다. 다른 탭을 닫고 다시 실행하세요.')
    // Both renderings use the same camera, even when the two fits differ.
    const c=cameras[index], width=c?.width??720, height=c?.height??800
    const yaw=(c ? index===8?0:c.yaw : 22.5+45*((index-17)%8))*Math.PI/180
    const camera=c?sourceCamera(c):intermediate(models[0].bounds,yaw,index<25?12:53,width,height)
    const referenceHeight=Math.max(...models.map(m=>m.height))
    return models.map(({model})=>{
      const close=render(renderer,model,camera,width,height)
      const iou=c?overlap(masks[index],close.rgba):null
      const battle=renderBattle(renderer,model,-yaw,referenceHeight)
      return {close,iou,battle}
    })
  }
  return {build,compare,clear}
}
