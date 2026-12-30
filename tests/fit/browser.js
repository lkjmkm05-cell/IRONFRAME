import * as T from '../../dist/t.js'
import {reverse} from '../../dist/v2/auto/session.js'
import {defaults} from '../../dist/v2/fit/shape.js'
import {specimens,photos,metrics,specimenParts} from './synthetic.js'

export function backdrop(ctx,complex,dark){
  ctx.fillStyle=dark?'#3c8a4c':'#9be79c'
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)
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
export async function files(index,complex=false,{evaluation=true,dark=false,variant=false,portrait=dark}={}){
  const truth=index<0?defaults:specimens(evaluation)[index]
  const scene=new T.Scene(),camera=new T.Camera(),robot=new T.Group()
  const parts=specimenParts(truth,variant)
  robot.add(...Object.values(parts))
  robot.scale.setScalar(.5)
  const key=new T.DirectionalLight(0xfff2df,2.1)
  key.position.set(-3,6,4)
  scene.add(robot,new T.HemisphereLight(0xe5f6ff,0x97939c,2.4),key)
  renderer??=new T.WebGLRenderer({antialias:true,alpha:true})
  const views=photos(truth,index,{variant,portrait})
  const {width,height}=views[0]
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d')
  const images=[]
  for(const [i,view] of views.entries()){
    camera.projectionMatrix.fromArray(view.matrix)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    if(renderer.domElement.width!==width||renderer.domElement.height!==height)
      renderer.setSize(width,height)
    renderer.render(scene,camera)
    backdrop(ctx,complex,dark)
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

export async function evaluate(index,complex=false,options={}){
  const images=await files(index,complex,options)
  const worker=new Worker(new URL('../../dist/v2/fit/worker.js',import.meta.url),{type:'module'})
  try{
    const result=await new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>{if(data.result)resolve(data.result)}
      worker.onerror=e=>reject(Error(e.message))
      worker.postMessage(options.reversed?reverse(images):images)
    })
    return {robot:index+1,truth:index<0?defaults:specimens(options.evaluation??true)[index],result}
  }finally{worker.terminate()}
}
export {metrics}
