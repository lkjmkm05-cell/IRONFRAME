import * as T from '../../dist/t.js'
import {camera} from '../../dist/v2/auto9/orbit.js'
import {lens} from '../../dist/v2/auto9/lens.js'
import {bodyFixture} from './bodies.js'

export async function bodyPhotos(index,evaluation){
  const {root,height,bounds}=bodyFixture(index,evaluation)
  const scene=new T.Scene(),cam=new T.Camera()
  const renderer=new T.WebGLRenderer({antialias:true})
  const width=768,h=1024
  renderer.setSize(width,h,false)
  renderer.setClearColor(0x99dbac)
  const light=new T.DirectionalLight(0xfff5e7,2)
  light.position.set(-3,6,4)
  root.scale.setScalar(1/height)
  root.position.y=-(bounds.max.y+bounds.min.y)/2/height
  scene.add(root,light,new T.HemisphereLight(0xf2f9ff,0x98939e,2.5))
  const files=[]
  try{
    for(let i=0;i<9;i++){
      const focal=lens(width,h,32),params=[0,0,Math.log(i===8?.41:.57),i===8?0:-i*Math.PI/4,i===8?Math.PI/2:.14,0]
      cam.projectionMatrix.fromArray(camera(params,focal,width,h).matrix)
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      renderer.render(scene,cam)
      files.push(new File([await new Promise(r=>renderer.domElement.toBlob(r))],(i+1)+'.png',{type:'image/png'}))
    }
    return files
  }finally{
    root.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})
    renderer.dispose();renderer.forceContextLoss()
  }
}
