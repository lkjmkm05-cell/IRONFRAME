import * as T from '../../dist/t.js'
import {specimens,photos,specimenParts} from './synthetic.js'
import {backdrop} from './browser.js'

const palettes=[
  [0xf0f1ed,0x23252b,0x909c9f,0xda303f,0x235ebb,0xf3cd28,0x2eaa69],
  [0xfaf9f5,0x181b20,0x838990,0xc3262b,0x234ab0,0xf8d433,0x218552]
]

// 조정과 평가에서 치수, 배색, 광원의 색·세기·방향을 분리한다.
export function sampleRobot({index,evaluation,variant}){
  const truth=specimens(evaluation)[index]
  const parts=specimenParts(truth,variant),paint={},names={}
  const palette=palettes[Number(evaluation)]
  const materials=new Map()
  for(const group of Object.values(parts))for(const mesh of group.children){
    const id=mesh.userData.plate
    if(!id)continue
    if(!materials.has(mesh.material))materials.set(mesh.material,materials.size)
    const family=materials.get(mesh.material)
    const asymmetry=group.name.endsWith('L')&&(index+family)%2===0
    const slot=(family*(evaluation?3:2)+index+(asymmetry?2:0)+(evaluation?1:0))%7
    paint[id]=palette[slot]
    names[id]=mesh.name
    mesh.material=mesh.material.clone()
    mesh.material.color.setHex(paint[id])
  }
  return {parts,truth,paint,names}
}

export function lights(scene,{index,evaluation,light}){
  const offset=(evaluation ? .3:-.2)+.08*Math.sin(index*2)
  const warm=light==='warm',side=light==='side'
  const source=new T.DirectionalLight(warm?(evaluation?0xffba65:0xffcc89):0xffffff,
    (side?4.6:warm?2.7:1.05)+offset)
  source.position.set((evaluation?1:-1)*(side?5:2),side?1:5,2+offset)
  const fill=new T.HemisphereLight(warm?0xffdb9b:0xffffff,warm?0xd99851:0xe5ebf1,
    (side?1.35:warm?2.9:4.1)-offset)
  scene.add(source,fill)
  return [source,fill]
}

let renderer,labels
export function setCamera(camera,view){
  const projection=new T.Matrix4().fromArray(view.matrix)
  const eye=new T.Vector4(0,0,1,0).applyMatrix4(projection.clone().invert())
  camera.position.set(eye.x/eye.w,eye.y/eye.w,eye.z/eye.w)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  camera.projectionMatrix.copy(projection).multiply(camera.matrixWorld)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}

// 정답은 실제 WebGL 깊이 검사로 표시된 메시 번호다. 추정용 래스터라이저를 사용하지 않는다.
export async function capture(options,reference=true){
  const {parts,truth,paint,names}=sampleRobot(options)
  const {index,background,variant}=options
  const scene=new T.Scene(),camera=new T.Camera(),robot=new T.Group()
  robot.add(...Object.values(parts))
  robot.scale.setScalar(.5)
  scene.add(robot)
  const lamps=lights(scene,options)
  const views=photos(truth,index,{variant})
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  renderer??=new T.WebGLRenderer({antialias:true,alpha:true})
  renderer.setSize(512,512)
  const files=[],ids=Object.keys(paint),original=new Map()
  if(reference){
    labels??=new T.WebGLRenderer()
    labels.setSize(512,512)
    robot.traverse(mesh=>{
      if(!mesh.isMesh)return
      const i=ids.indexOf(mesh.userData.plate)
      original.set(mesh,[mesh.material,new T.MeshBasicMaterial({color:i<0?255:i+1})])
    })
  }
  for(const [i,view] of views.entries()){
    setCamera(camera,view)
    const exposure=1+.08*Math.sin(i*2.3+index)
    for(const lamp of lamps)lamp.intensity*=exposure
    renderer.render(scene,camera)
    for(const lamp of lamps)lamp.intensity/=exposure
    backdrop(ctx,background==='complex',background==='dark')
    ctx.drawImage(renderer.domElement,0,0)
    if(reference){
      view.rgba=ctx.getImageData(0,0,512,512).data
      for(const [mesh,[,label]] of original)mesh.material=label
      labels.render(scene,camera)
      ctx.drawImage(labels.domElement,0,0)
      const data=ctx.getImageData(0,0,512,512).data
      view.labels=new Uint8Array(512*512)
      for(let j=0;j<view.labels.length;j++){
        view.labels[j]=data[4*j+2]
        view.mask[j]=Number(view.labels[j]!==0)
      }
      for(const [mesh,[material]] of original)mesh.material=material
      ctx.putImageData(new ImageData(view.rgba,512,512),0,0)
    }
    const blob=await new Promise(resolve=>canvas.toBlob(resolve))
    files.push(new File([blob],(i+1)+'.png',{type:'image/png'}))
  }
  robot.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose()})
  for(const [,label] of original.values())label.dispose()
  return {files,views,truth,paint,names,ids}
}
