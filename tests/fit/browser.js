import * as T from '../../dist/t.js'
import {shapedRobot} from '../../dist/v2/fit/shape.js'
import {specimens,photos,metrics} from './synthetic.js'

function backdrop(ctx,complex){
  ctx.fillStyle='#9be79c'
  ctx.fillRect(0,0,512,512)
  if(!complex)return
  ctx.fillStyle='#bca88b'
  ctx.fillRect(0,0,512,512)
  for(let y=0;y<512;y+=46){
    ctx.fillStyle=y%92?'#795d4a':'#967856'
    ctx.fillRect(0,y,512,3)
    for(let x=0;x<512;x+=117){
      ctx.fillStyle=['#4f706d','#d9cfc0','#90806a'][(x/117+y/46)%3]
      ctx.fillRect(x,y+3,114,41)
    }
  }
}

let renderer
export async function files(index,complex=false){
  const truth=specimens(true)[index]
  const scene=new T.Scene(),camera=new T.Camera(),robot=new T.Group()
  const {parts}=shapedRobot(truth)
  robot.add(...Object.values(parts))
  robot.scale.setScalar(.5)
  const key=new T.DirectionalLight(0xfff2df,2.1)
  key.position.set(-3,6,4)
  scene.add(robot,new T.HemisphereLight(0xe5f6ff,0x97939c,2.4),key)
  renderer??=new T.WebGLRenderer({antialias:true,alpha:true})
  renderer.setSize(512,512)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d')
  const images=[]
  for(const [i,view] of photos(truth,index).entries()){
    camera.projectionMatrix.fromArray(view.matrix)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    renderer.render(scene,camera)
    backdrop(ctx,complex)
    ctx.drawImage(renderer.domElement,0,0)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve))
    images.push(new File([blob],(i+1)+'.png',{type:'image/png'}))
  }
  robot.traverse(obj=>{
    obj.geometry?.dispose()
    obj.material?.dispose()
  })
  return images
}

export async function evaluate(index,complex){
  const images=await files(index,complex)
  const worker=new Worker(new URL('../../dist/v2/fit/worker.js',import.meta.url),{type:'module'})
  try{
    const result=await new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>{if(data.result)resolve(data.result)}
      worker.onerror=e=>reject(Error(e.message))
      worker.postMessage(images)
    })
    return {robot:index+1,truth:specimens(true)[index],result}
  }finally{worker.terminate()}
}
export {metrics}
