import * as T from '../../t.js'
import {Quality} from '../../performance.js'

const unitHeight=5.3
// One Three.js unit is one metre. The arena is a greybox until stage 4.
function buildGround(scene,width,depth){
  const group=new T.Group()
  const floor=new T.Mesh(new T.PlaneGeometry(width,depth),new T.MeshStandardMaterial({color:0x22333f,roughness:.9}))
  floor.rotation.x=-Math.PI/2;group.add(floor)
  const lines=(step,color,y)=>{
    const points=[]
    for(let x=0;x<=width/2;x+=step)for(const s of x?[-x,x]:[0])points.push(s,y,-depth/2,s,y,depth/2)
    for(let z=0;z<=depth/2;z+=step)for(const s of z?[-z,z]:[0])points.push(-width/2,y,s,width/2,y,s)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(points),3))
    group.add(new T.LineSegments(g,new T.LineBasicMaterial({color})))
  }
  lines(10,0x344c5b,.02);lines(50,0x6fb3c2,.05)
  const wall=new T.MeshStandardMaterial({color:0x3d5565,roughness:.8})
  for(const [x,z,w,d] of [[0,-depth/2-.5,width+2,1],[0,depth/2+.5,width+2,1],[-width/2-.5,0,1,depth],[width/2+.5,0,1,depth]]){
    const side=new T.Mesh(new T.BoxGeometry(w,4,d),wall)
    side.position.set(x,2,z);group.add(side)
  }
  // Posts give distances some scale on an otherwise flat field.
  const post=new T.BoxGeometry(1.2,10,1.2),paint=new T.MeshStandardMaterial({color:0xc98a4b,roughness:.7})
  for(let x=-100;x<=100;x+=50)for(const z of [-1,1]){
    if(Math.abs(x)>width/2)continue
    const p=new T.Mesh(post,paint);p.position.set(x,5,z*(depth/2-1));group.add(p)
  }
  scene.add(group)
  return group
}
function buildUnit(scene){
  const unit=new T.Group(),armour=new T.MeshStandardMaterial({color:0xd7e3e8,roughness:.55})
  const body=new T.Mesh(new T.CapsuleGeometry(1,unitHeight-2,6,16),armour)
  body.position.y=unitHeight/2
  const visor=new T.Mesh(new T.BoxGeometry(1.1,.35,.4),new T.MeshBasicMaterial({color:0x5ff0cf}))
  visor.position.set(0,unitHeight-1.1,.85)
  const nose=new T.Mesh(new T.ConeGeometry(.5,1.2,3),new T.MeshBasicMaterial({color:0x5ff0cf}))
  nose.rotation.x=Math.PI/2;nose.position.set(0,.12,2.2)
  unit.add(body,visor,nose);scene.add(unit)
  return unit
}

function buildShadow(scene){
  const mark=new T.Mesh(new T.RingGeometry(1.1,1.35,40),new T.MeshBasicMaterial({color:0x5ff0cf,transparent:true,opacity:.6,depthWrite:false}))
  mark.rotation.x=-Math.PI/2;mark.position.y=.08
  scene.add(mark)
  return mark
}
const tint={OverheatShutdown:0x9a3a30,LandingVent:0xe7b36a,ShieldGuard:0x7fb4ff,ChaffStep:0xa8fff0}

export function createView(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.3,450)
  scene.background=new T.Color(0x0f1f2b)
  scene.fog=new T.FogExp2(0x0f1f2b,.0028)
  scene.add(new T.HemisphereLight(0xe8f6ff,0x53616b,2))
  const sun=new T.DirectionalLight(0xfff0d8,2);sun.position.set(-40,80,50);scene.add(sun)
  const unit=buildUnit(scene),shadow=buildShadow(scene),quality=new Quality()
  let ground,size='',w=0,h=0,ratio=0
  function render(state,config,elapsed){
    const {width,depth}=config.balance.metadata.arena_size_m
    if(size!==width+'x'+depth){
      if(ground){
        scene.remove(ground)
        ground.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
      }
      ground=buildGround(scene,width,depth);size=width+'x'+depth
    }
    quality.sample(elapsed)
    const W=canvas.clientWidth,H=canvas.clientHeight,R=quality.scale(devicePixelRatio).world
    if(W&&H&&(W!==w||H!==h||R!==ratio)){
      w=W;h=H;ratio=R
      renderer.setPixelRatio(R);renderer.setSize(W,H,false)
      camera.aspect=W/H;camera.updateProjectionMatrix()
    }
    const {x,y,z,yaw,redline}=state.unit,action=state.unit.state
    unit.position.set(x,y,z);unit.rotation.y=yaw
    unit.children[0].material.color.setHex(tint[action]??(redline?0xffb08a:0xd7e3e8))
    shadow.position.x=x;shadow.position.z=z
    camera.position.set(x,11+y*.8,z+22);camera.lookAt(x,3.5+y*.8,z-8)
    renderer.render(scene,camera)
  }
  return {render}
}
