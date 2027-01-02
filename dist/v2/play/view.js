import * as T from '../../t.js'
import {Quality} from '../../performance.js'
import {buildArena,drone} from './arena.js'
import {attacks,bodyHeight,cover} from './match.js'
import {hasten} from '../artic/gaze.js'

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const TAU=2*Math.PI
function glow(size,opacity){
  const plane=new T.Mesh(new T.PlaneGeometry(size,size),
    new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{strength:{value:opacity}},
      vertexShader:'varying vec2 p;void main(){p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 p;uniform float strength;void main(){gl_FragColor=vec4(.01,.019,.032,strength*pow(max(0.,1.-dot(p,p)),2.));}'}))
  plane.rotation.x=-Math.PI/2;plane.position.y=.03
  return plane
}
function ring(inner,outer,color,angle=TAU){
  const a=new T.Mesh(new T.RingGeometry(inner,outer,80,1,Math.PI*.5-angle*.5,angle),
    new T.MeshBasicMaterial({color,transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide}))
  a.rotation.x=Math.PI/2
  return a
}
function floorStand(scene) {
  const base=new T.Group()
  const shape=new T.CylinderGeometry(3.48,3.8,.22,64)
  const platform=new T.Mesh(shape,new T.MeshStandardMaterial({color:0x263844,roughness:.55,metalness:.21}))
  platform.position.y=-.105
  base.add(platform)
  for(const [a,b,color,h] of [[3.5,3.61,0x36eec6,-.038],[3.24,3.27,0xbafdf0,.008],[2.54,2.55,0x809fae,.01]]){
    const trim=ring(a,b,color);trim.position.y=h;base.add(trim)
  }
  for(let i=0;i<4;i++){
    const r=ring(3.10,3.16,0xa3fff4,.68)
    r.position.y=.013;r.rotation.z=i*Math.PI*.5
    base.add(r)
  }
  scene.add(base);return base
}

export function disposeBody(body){
  const materials=new Set()
  body.traverse(mesh=>{
    if(!mesh.isMesh)return
    mesh.geometry.dispose()
    for(const material of [].concat(mesh.material))materials.add(material)
  })
  for(const material of materials){material.map?.dispose();material.dispose()}
}

export function field(canvas,actor){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.autoClear=true
  const camera=new T.PerspectiveCamera(38,1,.12,130)
  const scene=new T.Scene()
  scene.background=new T.Color(0x0b1723)
  scene.fog=new T.FogExp2(0x1d3241,.015)
  const animate=buildArena(scene)
  const base=floorStand(scene)
  const hero=new T.Group(),shadow=glow(5.35,.82)
  shadow.scale.y=.65
  hero.add(actor.body,shadow)
  const halo=ring(1.62,1.68,0x6effd6,4.84)
  halo.position.y=.038
  const nose=new T.Mesh(new T.ConeGeometry(.18,.4,3),new T.MeshBasicMaterial({color:0x9cffdf}))
  nose.rotation.x=Math.PI/2;nose.position.set(0,.06,1.99);hero.add(halo,nose)
  const slash=ring(2.5,2.72,0xffffff,1.32)
  hero.add(slash)
  // 방패를 든 동안 막는 범위. 뒤에서 보면 방패가 몸에 가려 바닥에 표시한다.
  const arc=ring(2.02,2.2,0x8fc7ff,2*cover)
  arc.position.y=.05
  hero.add(arc)
  scene.add(hero)
  const obstacles=[],shots=[],debris=[]
  for(let i=0;i<3;i++){
    const object=new T.Group(),model=drone(),s=glow(3.8,.55)
    const mark=ring(1.48,1.54,0xffb687)
    mark.position.y=.042
    object.add(model,s,mark);scene.add(object);object.visible=false
    obstacles.push({model,object,mark})
  }
  const bolt=new T.CapsuleGeometry(.11,.7,3,6),hot=new T.MeshBasicMaterial({color:0xff783b})
  const bulb=new T.Mesh(new T.SphereGeometry(.135,8,6),new T.MeshBasicMaterial({color:0xfff4b8}))
  const spark=new T.BoxGeometry(.09,.09,.44)
  const tracer=new T.MeshBasicMaterial({color:0x8dffe6}),bullets=new Map()
  const palette=[0xebffff,0xffc57b,0xff643e,0x7affeb].map(color=>new T.MeshBasicMaterial({color}))
  const quality=new Quality()
  let w=0,h=0,dpr=0,stamp=0,lurch=0
  function resize(elapsed){
    const W=canvas.clientWidth,H=canvas.clientHeight
    if(!W||!H)return
    quality.sample(elapsed)
    const ratio=quality.scale(devicePixelRatio).world
    if(w!==W||h!==H||dpr!==ratio){
      w=W;h=H;dpr=ratio;camera.aspect=w/h
      renderer.setPixelRatio(ratio);renderer.setSize(w,h,false)
      camera.updateProjectionMatrix()
    }
  }
  function sparks(e){
    const n=e.type==='kill'?18:9
    for(let i=0;i<n;i++){
      let item=debris.find(d=>d.life<=0)
      if(!item){
        item={mesh:new T.Mesh(spark,palette[0]),v:V()}
        scene.add(item.mesh);debris.push(item)
      }
      const a=Math.random()*TAU,r=3+Math.random()*6
      item.v.set(r*Math.cos(a),Math.random()*8-1,r*Math.sin(a))
      item.mesh.position.set(e.x,1.98,e.z)
      item.mesh.material=palette[e.type==='damage'?2:e.type==='block'?3:i%4]
      item.mesh.lookAt(item.mesh.position.clone().add(item.v))
      item.life=.19+Math.random()*.24;item.mesh.visible=true
    }
  }
  // 카메라가 본 기체의 방향이 얼마나 빨리 바뀌는지 재어, 방향별 사진을 섞는 폭을 정한다.
  let facing
  function turned(dt){
    const now=Math.atan2(camera.position.x-hero.position.x,camera.position.z-hero.position.z)-hero.rotation.y
    const gone=facing===undefined?0:Math.abs(Math.atan2(Math.sin(now-facing),Math.cos(now-facing)))
    facing=now
    if(actor.haste&&dt>0)actor.haste.value=hasten(actor.haste.value,gone/dt,dt)
  }
  function project(x,y,z){
    const v=V(x,y,z).project(camera)
    return [(v.x+1)*w*.5,(1-v.y)*h*.5]
  }
  function launch(b){
    const mesh=new T.Mesh(bolt,tracer),from=actor.gun?actor.gun.muzzle():V(b.x,1.95,b.z)
    mesh.quaternion.setFromUnitVectors(V(0,1,0),V(b.vx,0,b.vz).normalize())
    scene.add(mesh)
    bullets.set(b,{mesh,left:b.left,from:from.sub(V(b.x,1.95,b.z))})
  }
  function battle(game,dt,events){
    resize(dt*1000)
    const p=game.player,clock=game.time
    base.visible=false;halo.visible=nose.visible=true
    scene.fog.density=.012;hero.position.set(p.x,0,p.z)
    hero.rotation.y=game.motor.yaw
    const {mode,t}=game.pose()
    actor.ready=game.arms()
    actor.apply(mode,t,dt)
    const strike=attacks[mode],swing=mode==='kick'?t-.53:t-.435
    slash.visible=!!strike&&!(mode==='punch'&&actor.blade)&&Math.abs(swing)<.143
    if(slash.visible){
      slash.position.set(0,mode==='kick'?1.6:2.84,-.08)
      slash.rotation.z=swing*3
      slash.material.color.set(mode==='kick'?0xffbf72:0x78ffde)
      slash.material.opacity=(1-Math.abs(swing)*7)*.83
      slash.scale.setScalar((mode==='kick'?1.29:1.07)+swing*.63)
    }
    arc.visible=game.guard>.05
    arc.material.opacity=game.guard>.6?.95:.4
    for(const e of events){
      if(e.type==='miss')continue
      if(e.type==='shoot'){launch(e.bullet);continue}
      if(e.kind==='katana')continue
      sparks(e);lurch=e.type==='damage'?.12:e.type==='block'?.03:.065
    }
    for(const d of debris)if(d.life>0){
      d.life-=dt;d.v.y-=19*dt
      d.mesh.position.addScaledVector(d.v,dt);d.mesh.visible=d.life>0
      d.mesh.scale.setScalar(Math.min(1,d.life*6))
    }
    const {target,d:range}=game.closest()
    for(const [i,{object,model,mark}] of obstacles.entries()){
      const f=game.foes[i]
      object.visible=!!f
      if(!f)continue
      object.position.set(f.x,0,f.z)
      model.position.y=1.95+.16*Math.sin(clock*3.2+f.id*2)
      model.rotation.y=Math.atan2(p.x-f.x,p.z-f.z)
      model.rotation.z=Math.sin(clock*2.9+f.id)*.07+f.flash*1.94
      model.scale.setScalar(f.hp<3?.87:1)
      mark.visible=f===target
      mark.material.color.set(range<=game.stats(game.gun?'shot':'punch').reach?0x80ffda:range<=attacks.kick.reach?0xffc76f:0xff805c)
    }
    for(let i=0;i<game.shots.length;i++){
      const q=game.shots[i]
      if(!shots[i]){
        const b=new T.Mesh(bolt,hot)
        b.add(bulb.clone());scene.add(b);shots.push(b)
      }
      const b=shots[i];b.visible=true;b.position.set(q.x,1.95,q.z)
      b.quaternion.setFromUnitVectors(V(0,1,0),V(q.vx,0,q.vz).normalize())
    }
    for(let i=game.shots.length;i<shots.length;i++)shots[i].visible=false
    for(const [b,{mesh,from,left}] of bullets){
      if(!game.bullets.includes(b)){scene.remove(mesh);bullets.delete(b);continue}
      // 총구에서 나와 드론 높이로 모인다.
      const k=Math.min(1,(left-b.left)/4)
      mesh.position.set(b.x+from.x*(1-k),1.95+from.y*(1-k),b.z+from.z*(1-k))
    }
    actor.body.position.y=game.hit>.18?.06:0
    const dist=Math.max(19,Math.min(27,11.25/camera.aspect))
    lurch=Math.max(0,lurch-1.6*dt)
    camera.position.set(p.x+Math.sin(clock*175)*lurch,19,p.z+dist)
    camera.lookAt(p.x,1.35,p.z);camera.updateMatrixWorld()
    animate(clock)
    turned(dt)
    actor.look?.(camera)
    renderer.render(scene,camera)
    return {target,range,mode,project}
  }
  function hangar(mode,t,angle,dt,inspect,scale,review=false,editing=false){
    resize(dt*1000)
    stamp+=dt;base.visible=true;halo.visible=nose.visible=slash.visible=arc.visible=false
    for(const o of obstacles)o.object.visible=false
    for(const o of shots)o.visible=false
    for(const {mesh} of bullets.values())scene.remove(mesh)
    bullets.clear()
    for(const o of debris){o.life=0;o.mesh.visible=false}
    scene.fog.density=.028
    actor.body.position.y=0;hero.position.set(0,0,0);hero.rotation.y=angle
    actor.apply(mode,t,dt)
    const portrait=w/h<=1
    const focus=editing?(portrait?0:.21):inspect?(portrait?.042:0):(portrait?0:-.208)
    // Reserve room for the kicking foot, the wings and the right-hand controls.
    const fit=Math.min(.715,Math.max(.49,1-125/h),(mode==='kick'?.84:mode==='punch'?1.02:1.21)*camera.aspect)
    const {width,height}=actor.rig
    const widthFit=portrait&&width ? .83*camera.aspect*height/width : Infinity
    const reviewFit=portrait?.31:Math.min(.60,.45*camera.aspect)
    const saberFit=editing&&actor.weapon?.id==='saber' ? .58*camera.aspect : Infinity
    const weaponFit=inspect&&actor.weapon?Math.min(.46,.46*camera.aspect):Infinity
    const size=Math.min(saberFit,weaponFit,inspect?fit:portrait?.47:.75,widthFit,review||editing?reviewFit:Infinity)*scale
    const distance=(bodyHeight/size)/(2*Math.tan(19*Math.PI/180))
    const center=bodyHeight*((review||editing)&&portrait?.5-.27/size:inspect?.48:portrait?.23:.48)
    // 크게 볼 때는 몸통이 아니라 얼굴을 가운데에 두고 눈높이에서 본다.
    const near=inspect?Math.max(0,Math.min(1,(scale-1.2)/1.3)):0,{pins,ground}=actor.rig
    const face=pins?.head?bodyHeight*((pins.head[1]-ground)/height+.045):.9*bodyHeight
    const x=(1-near)*focus*distance*2*camera.aspect*Math.tan(19*Math.PI/180)
    const y=portrait&&!inspect?center-bodyHeight*.05:center+(face-center)*near
    camera.position.set(x,y+distance*.144*(1-.9*near),distance)
    camera.lookAt(x,y,0)
    animate(stamp)
    turned(dt)
    actor.look?.(camera)
    renderer.render(scene,camera)
  }
  function replace(next){
    hero.remove(actor.body)
    disposeBody(actor.body)
    actor=next
    hero.add(actor.body)
  }
  return {battle,hangar,replace}
}
