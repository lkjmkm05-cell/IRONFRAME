// 긴 평가는 로컬 HTTP에서 따로 실행한다. 촬영본을 사용하지 않는다.
import * as T from '../../dist/t.js'
import {specimens,specimenParts} from '../fit/synthetic.js'
import {camera} from '../../dist/v2/auto9/orbit.js'
import {lens} from '../../dist/v2/auto9/lens.js'

let renderer
export async function shots(id,pattern=false){
  const parts=specimenParts(specimens(id>=0)[Math.abs(id)])
  const scene=new T.Scene(),cam=new T.Camera(),robot=new T.Group()
  if(id!==3)parts[id%2?'wingR':'wingL'].clear()
  if(id===1||id===2){
    const bar=new T.Mesh(new T.BoxGeometry(.12,.12,id===1?.63:.47),new T.MeshStandardMaterial({color:0x30476a}))
    bar.position.z=.16
    parts[id===1?'handR':'handL'].add(bar)
  }
  robot.add(...Object.values(parts))
  robot.scale.setScalar(.5)
  const key=new T.DirectionalLight(0xfff2df,2.1)
  key.position.set(-3,6,4)
  scene.add(robot,new T.HemisphereLight(0xe5f6ff,0x97939c,2.4),key)
  renderer??=new T.WebGLRenderer({antialias:true,alpha:true})
  const w=768,h=1024
  renderer.setSize(w,h)
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d'),files=[]
  for(let i=0;i<9;i++){
    const a=i+id*9
    const params=[.006*Math.cos(a),.008*Math.sin(3*a),Math.log((i===8?.40:.575)+.01*Math.cos(2*a)),
      i===8?0:-i*Math.PI/4+.014*Math.sin(a),i===8?Math.PI/2:.14+.025*Math.cos(a),.005*Math.sin(2*a)]
    cam.projectionMatrix.fromArray(camera(params,lens(w,h,32),w,h).matrix)
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    renderer.render(scene,cam)
    ctx.fillStyle=id%2?'#438553':'#9be79c'
    ctx.fillRect(0,0,w,h)
    if(pattern)for(let y=0;y<h;y+=54)for(let x=0;x<w;x+=75){
      ctx.fillStyle=['#795d4a','#d3b699','#367877'][(x/75+y/54)%3]
      ctx.fillRect(x,y,73,51)
    }
    ctx.drawImage(renderer.domElement,0,0)
    files.push(new File([await new Promise(r=>canvas.toBlob(r))],(i+1)+'.png',{type:'image/png'}))
  }
  robot.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})
  return files
}
