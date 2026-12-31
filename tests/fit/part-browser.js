import * as T from '../../dist/t.js'
import {backdrop} from './browser.js'
import {lights,setCamera} from './color-scene.js'
import {specimen,cameras,exact,measure} from './part-fixture.js'
import {createBaseRobotRig} from '../../dist/v2/base-robot-rig.js'
import {shapedRobot} from '../../dist/v2/fit/shape.js'
import {transforms} from '../../dist/v2/fit/fit.js'
import {findShapes} from '../../dist/v2/fit/part-shapes.js'
import {findWeapon} from './weapon-study.js'
import {installShapes} from '../../dist/v2/fit/shape-parts.js'
import {paintRobot} from '../../dist/v2/fit/paint.js'

let renderer
export async function files(index,evaluation,background){
  const robot=specimen(index,evaluation,'weapons')
  const group=new T.Group(),scene=new T.Scene(),camera=new T.Camera()
  group.add(...Object.values(robot.parts))
  group.scale.setScalar(.5)
  scene.add(group)
  lights(scene,{index,evaluation,light:'even'})
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d'),photos=[]
  renderer??=new T.WebGLRenderer({antialias:true,alpha:true})
  renderer.setSize(512,512)
  for(const [i,view] of cameras(index).entries()){
    setCamera(camera,view)
    renderer.render(scene,camera)
    backdrop(ctx,background==='complex',background==='dark')
    ctx.drawImage(renderer.domElement,0,0)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve))
    photos.push(new File([blob],(i+1)+'.png',{type:'image/png'}))
  }
  const materials=new Set()
  group.traverse(obj=>{if(obj.isMesh){obj.geometry.dispose();materials.add(obj.material)}})
  for(const material of materials)material.dispose()
  return photos
}

async function product(photos,workerUrl){
  const worker=new Worker(workerUrl,{type:'module'})
  let start
  try{
    return await new Promise((resolve,reject)=>{
      worker.onerror=e=>reject(Error(e.message))
      worker.onmessage=({data})=>{
        if(data.stage==='머리 모양 확인'&&data.fraction===0)start=performance.now()
        if(data.result)resolve({result:data.result,weaponMs:data.weaponMs??null,ms:start==null?null:performance.now()-start})
      }
      worker.postMessage(photos)
    })
  }finally{worker.terminate()}
}

export function metrics(robot,index,result,shapes){
  return {head:robot.head,pack:robot.pack,wing:robot.wing,weapon:robot.weapon?.side??null,
    headScore:measure(robot,index,result.values,shapes,'head'),
    packScore:measure(robot,index,result.values,shapes,'pack'),
    weaponScore:measure(robot,index,result.values,shapes,'weapon')}
}

export function ideal(index,evaluation){
  const {robot,views}=exact(index,evaluation,'weapons')
  const {rig}=createBaseRobotRig(),values=robot.truth
  const matrices=transforms(rig.pins,{...values,x:0,y:0,z:0,pitch:0,yaw:0,roll:0,scale:1})
  const projection={rig,matrices,images:views}
  const shapes={...findShapes(projection,values),weapon:findWeapon(projection,values)}
  return {...metrics(robot,index,{values},shapes),states:serialShapes(shapes,false)}
}

function serialShapes(shapes,mesh=true){
  return Object.fromEntries(Object.entries(shapes??{}).map(([key,{positions,indices,...shape}])=>[key,{
    ...shape,triangles:indices?.length/3||0,
    ...(mesh&&positions?{positions:[...positions],indices:[...indices]}:{})
  }]))
}

export async function evaluate(index,evaluation,background,baseline=false){
  const photos=await files(index,evaluation,background)
  const {result,ms,weaponMs}=await product(photos,new URL('./part-study-worker.js',import.meta.url))
  const {shapes,...common}=result
  const old=baseline?await product(photos,new URL('../../dist/v2/fit/part-reference-worker.js',import.meta.url)):null
  const same=old?JSON.stringify(old.result)===JSON.stringify(common):null
  const robot=specimen(index,evaluation,'weapons')
  return {index,background,evaluation,result:{...common,shapes:serialShapes(shapes)},
    ms,same,weaponMs,metrics:metrics(robot,index,result,shapes)}
}

export function comparison(index,data){
  const canvas=document.createElement('canvas')
  canvas.width=1530;canvas.height=1440
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#0b1721'
  ctx.fillRect(0,0,1530,1440)
  ctx.fillStyle='#f3fcff';ctx.font='bold 32px system-ui'
  ctx.fillText('사진 모양 비교 · 평가 기체 '+(index+1),34,45)
  const truth=specimen(index,true,'weapons')
  const base=shapedRobot(data.values),fitted=shapedRobot(data.values)
  paintRobot(base.parts,data.colors)
  const shapes=Object.fromEntries(Object.entries(data.shapes??{}).map(([id,s])=>[id,s.positions?
    {...s,positions:new Float32Array(s.positions),indices:new Uint32Array(s.indices)}:s]))
  const install=installShapes(fitted.parts,shapes)
  paintRobot(fitted.parts,{...data.colors,...install.colors})
  const camera=new T.PerspectiveCamera(32,500/430,.01,50)
  const render=new T.WebGLRenderer({antialias:true,alpha:true})
  render.setSize(500,430)
  for(const [col,model] of [truth,base,fitted].entries()){
    const scene=new T.Scene()
    scene.add(...Object.values(model.parts))
    lights(scene,{index,evaluation:true,light:'even'})
    ctx.fillStyle='#aee6d5';ctx.font='bold 24px system-ui'
    ctx.fillText(['정답 기체','3단계 결과','4단계 결과'][col],col*510+32,86)
    for(const [row,eye] of [[0,.6,4.6],[4.6,.6,0],[0,.6,-4.6]].entries()){
      camera.position.set(...eye)
      camera.lookAt(0,.08,0)
      const x=col*510+5,y=103+row*441
      ctx.fillStyle='#172c3b';ctx.fillRect(x,y,500,430)
      render.render(scene,camera)
      ctx.drawImage(render.domElement,x,y)
      ctx.font='18px system-ui';ctx.fillStyle='#c5dceb'
      ctx.fillText(['앞','옆','뒤'][row],x+17,y+27)
    }
    scene.traverse(obj=>{if(obj.isMesh){obj.geometry.dispose();obj.material.dispose()}})
  }
  render.dispose()
  return canvas
}
