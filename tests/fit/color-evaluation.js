import * as T from '../../dist/t.js'
import {shapedRobot} from '../../dist/v2/fit/shape.js'
import {paintRobot} from '../../dist/v2/fit/paint.js'
import {capture,lights,sampleRobot} from './color-scene.js'
import {errors} from './color-metric.js'
import {createBaseRobotRig} from '../../dist/v2/base-robot-rig.js'
import {transforms} from '../../dist/v2/fit/fit.js'
import {photoColors} from '../../dist/v2/fit/color.js'

export function referenceProjection({views,truth}){
  const {parts,rig}=createBaseRobotRig()
  const pose={x:0,y:0,z:0,pitch:0,yaw:0,roll:0,scale:1}
  return {parts,images:views,matrices:transforms(rig.pins,{...truth,...pose})}
}

// 브라우저에서 직접 실행할 때는 실제 제품 워커를 사용한다.
export async function evaluate(options){
  const sample=await capture(options)
  const worker=new Worker(new URL('../../dist/v2/fit/worker.js',import.meta.url),{type:'module'})
  try{
    const result=await new Promise((resolve,reject)=>{
      worker.onerror=e=>reject(Error(e.message))
      worker.onmessage=({data})=>{if(data.result)resolve(data.result)}
      worker.postMessage(sample.files)
    })
    const ideal=photoColors(referenceProjection(sample))
    return {actual:errors(sample,result.colors),ideal:errors(sample,ideal),result}
  }finally{worker.terminate()}
}

// 세 모델에 동일한 카메라와 광원을 사용한다. 반환 캔버스는 비교 자료 저장용이다.
export function comparison(options,result){
  const canvas=document.createElement('canvas')
  canvas.width=1800
  canvas.height=860
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#0a131e'
  ctx.fillRect(0,0,1800,860)
  ctx.fillStyle='#eaf4ff'
  ctx.font='bold 38px system-ui'
  ctx.fillText('사진 색 적용 비교',44,65)
  ctx.textAlign='right'
  ctx.fillStyle='#9cb5ca'
  ctx.font='26px system-ui'
  ctx.fillText('평가 기체 '+String(options.index+1).padStart(2,'0')+'   /   고른 빛 · 밝은 단색',1756,62)

  const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
  renderer.setSize(576,610)
  const camera=new T.PerspectiveCamera(30,576/610,.01,50)
  camera.position.set(-1.28,.72,4.38)
  camera.lookAt(0,0,0)
  const {parts:truth}=sampleRobot(options)
  const base=shapedRobot(result.values),colored=shapedRobot(result.values)
  const {count,total}=paintRobot(colored.parts,result.colors)
  const panels=[[truth,'정답 기체'],[base.parts,'비율만 적용'],[colored.parts,'비율과 사진 색 적용']]
  for(const [i,[parts,title]] of panels.entries()){
    const x=24+i*588
    const scene=new T.Scene()
    lights(scene,options)
    scene.add(...Object.values(parts))
    renderer.render(scene,camera)
    const gradient=ctx.createLinearGradient(0,100,0,820)
    gradient.addColorStop(0,'#203344')
    gradient.addColorStop(1,'#101f2c')
    ctx.fillStyle=gradient
    ctx.fillRect(x,100,576,724)
    ctx.fillStyle='#07131d'
    ctx.beginPath()
    ctx.ellipse(x+288,654,168,18,0,0,Math.PI*2)
    ctx.fill()
    ctx.drawImage(renderer.domElement,x,106)
    ctx.textAlign='center'
    ctx.fillStyle=i===2?'#71ffcb':'#f1f6fb'
    ctx.font='bold 32px system-ui'
    ctx.fillText(title,x+288,749)
    ctx.font='23px system-ui'
    ctx.fillStyle='#b2c8db'
    const subtitle=['합성 사진의 원본','기본 재질 색',count+' / '+total+'곳에 색 적용'][i]
    ctx.fillText(subtitle,x+288,791)
    scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose()})
  }
  renderer.dispose()
  return canvas
}
