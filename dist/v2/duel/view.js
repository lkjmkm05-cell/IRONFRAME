import * as T from '../../t.js'
import {blocked} from '../combat/arena.js'
import {bossNames} from './hud.js'
import {Warnings,bossCamera} from './boss-view.js'
import {Quality} from '../../performance.js'
import {Puppet,botRobot} from './puppet.js'
import {Sparks,Towers} from './scenery.js'
import {reticle,sights} from './sight.js'

// One Three.js unit is one metre.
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
// 화면 밖에 있는 상대와 나를 향해 오는 탄의 방향. 0은 화면 위쪽(앞), 양수는 오른쪽이다.
const eye=new T.Vector3()
function threats(state,camera,forward){
  const {unit}=state,marks=[]
  const add=(p,hot)=>{
    eye.set(p.x,p.y+(p.boss?p.height/2:2.65),p.z).project(camera)
    if(eye.z<1&&Math.abs(eye.x)<.96&&Math.abs(eye.y)<.96)return
    const dx=p.x-unit.x,dz=p.z-unit.z
    const bossAim=state.others.length&&p.warning&&p.warning.kind!=='slam'?(p.target===unit.slot?' · 나':' · 아군'):''
    marks.push({hot,name:p.warning?bossNames[p.warning.kind]+bossAim:undefined,angle:Math.atan2(dx*Math.cos(forward)+dz*Math.sin(forward),dx*Math.sin(forward)-dz*Math.cos(forward))})
  }
  for(const u of [state.enemy,...state.others])if(u.slot%2&&u.hp)add(u,false)
  const near=state.shots.filter(b=>b.target===unit.slot).map(b=>({...b,d:Math.hypot(b.x-unit.x,b.y-unit.y,b.z-unit.z)})).filter(b=>b.d<70).sort((a,b)=>a.d-b.d)
  for(const b of near.slice(0,2))add(b,true)
  return marks
}

export function createView(canvas,actors){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.3,450)
  scene.background=new T.Color(0x0f1f2b)
  scene.fog=new T.FogExp2(0x0f1f2b,.0028)
  scene.add(new T.HemisphereLight(0xe8f6ff,0x53616b,2))
  const sun=new T.DirectionalLight(0xfff0d8,2);sun.position.set(-40,80,50);scene.add(sun)
  const quality=new Quality(),pool=[]
  // 봇의 기체는 처음 나올 때 한 번만 만든다.
  // A single soft radial texture shared by the four seats. Depth testing
  // keeps the halo behind the robot, and a tower hides the entire halo.
  const glow=document.createElement('canvas')
  glow.width=glow.height=128
  const ctx=glow.getContext('2d'),ramp=ctx.createRadialGradient(64,64,0,64,64,64)
  for(const [r,color] of [[0,'#fff4aecc'],[.46,'#ffc34d99'],[.74,'#ff942b44'],[1,'#ff861000']])ramp.addColorStop(r,color)
  ctx.fillStyle=ramp;ctx.fillRect(0,0,128,128)
  const halo=new T.SpriteMaterial({map:new T.CanvasTexture(glow),blending:T.AdditiveBlending,depthWrite:false})
  const lights=Array.from({length:4},()=>{
    const light=new T.Sprite(halo)
    light.scale.set(7,8.6,1)
    scene.add(light)
    return light
  })
  const warnings=new Warnings(scene)
  const puppets=[new Puppet(scene,actors[0],false)]
  let lineup=actors,regularOpponent
  const puppet=slot=>puppets[slot]??=new Puppet(scene,botRobot(),slot%2===1,slot%2?[1.3,.7,.55]:[.6,1,.95])
  const bolt=new T.SphereGeometry(1,8,6)
  const mark=reticle(),aim=mark.group
  scene.add(aim)
  // 조준 글자를 놓을 화면 위치. 표적이 화면 밖이면 없다.
  function label(sight){
    if(!aim.visible)return null
    eye.copy(aim.position).project(camera)
    if(eye.z>1||Math.abs(eye.x)>.96||Math.abs(eye.y)>.96)return null
    const middle=(1-eye.y)/2*h,at=(x,y)=>eye.set(x*aim.scale.x,y*aim.scale.y,0).applyQuaternion(camera.quaternion).add(aim.position).project(camera)
    const edge=(at(3.7,0).x+1)/2*w
    at(0,sights[sight].top??4.1)
    return {x:(eye.x+1)/2*w,y:(1-eye.y)/2*h,edge,middle}
  }
  // 탄은 총구에서 나타나 6틱 안에 실제 탄도와 합쳐진다. 판정은 바뀌지 않는다.
  const flights=new Map(),merge=6
  function effects(shots,dt,boss){
    const live=new Set(shots.map(b=>b.id))
    for(const id of flights.keys())if(!live.has(id))flights.delete(id)
    while(pool.length<shots.length){
      const mesh=new T.Mesh(bolt,new T.MeshBasicMaterial())
      pool.push(mesh)
      scene.add(mesh)
    }
    pool.forEach((mesh,i)=>{
      const b=shots[i]
      mesh.visible=!!b
      if(!b)return
      let flight=flights.get(b.id)
      if(flight)flight.age+=dt*60
      else flights.set(b.id,flight={age:0,from:puppet(b.owner).muzzle()})
      let centre=2.65
      if(boss){
        const d=Math.hypot(b.x-boss.x,b.z-boss.z)
        centre+=(boss.height/2-2.65)*Math.max(0,1-d/35)
      }
      mesh.position.set(b.x,b.y+centre,b.z)
      mesh.lookAt(b.x+b.dir.x,b.y+2.65+b.dir.y,b.z+b.dir.z)
      mesh.position.addScaledVector(flight.from,Math.max(0,1-flight.age/merge))
      mesh.material.color.setHex(b.owner%2?0xff7845:0x93ffeb)
      const r=b.weapon==='auto_shotgun'?.14:.27
      mesh.scale.set(r,r,b.weapon==='railgun'?3.2:1)
    })
  }
  const sparks=new Sparks(scene)
  let ground,towers,arena,size='',w=0,h=0,ratio=0,back=13.2
  function render(state,config,elapsed,running,sight,jolt,place=null,bossRules=null){
    const {width,depth}=config.balance.metadata.arena_size_m
    if(size!==width+'x'+depth){
      if(ground){
        scene.remove(ground)
        ground.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
      }
      ground=buildGround(scene,width,depth);size=width+'x'+depth
    }
    if(!towers||arena!==place){
      if(towers){scene.remove(towers.group);towers.dispose()}
      towers=new Towers(arena=place)
      scene.add(towers.group)
    }
    quality.sample(elapsed)
    const W=canvas.clientWidth,H=canvas.clientHeight,R=quality.scale(devicePixelRatio).world
    if(W&&H&&(W!==w||H!==h||R!==ratio)){
      w=W;h=H;ratio=R
      renderer.setPixelRatio(R);renderer.setSize(W,H,false)
      camera.aspect=W/H
      // 세로 화면은 아래쪽 버튼이 높으므로 조금 물러나 장면을 올린다.
      back=W<H?16:13.2
      if(W<H)camera.setViewOffset(W,H,0,H*.07*Math.min(1,Math.max(0,(H/W-1.6)*2.5)),W,H);else camera.clearViewOffset()
      camera.updateProjectionMatrix()
    }
    const {x,y,z}=state.unit,e=state.enemy,dt=running?Math.min(.1,elapsed/1000):0
    const mine=lineup[state.unit.sortie]
    if(puppets[0].actor!==mine)puppets[0].use(mine)
    const all=[state.unit,e,...state.others],bySlot=new Map(all.map(u=>[u.slot,u]))
    for(const [slot,p] of puppets.entries())if(p&&!bySlot.has(slot))p.update(null)
    for(const light of lights)light.visible=false
    for(const u of all){
      if(u.awakening?.left&&(!place||!blocked(state.unit,u,place.towers))){
        const light=lights[u.slot]
        light.visible=true
        light.position.set(u.x,u.y+2.65,u.z)
      }
      const v=bySlot.get(u.target)??(u.slot%2?state.unit:e)
      const body=puppet(u.slot)
      if(u.boss&&(state.hidden||place&&blocked(state.unit,u,place.towers))){body.update(null);continue}
      body.update(u,Math.atan2(v.x-u.x,v.z-u.z),Math.hypot(v.x-u.x,v.y-u.y,v.z-u.z),dt)
    }
    aim.visible=e.hp>0
    // 가려진 상대까지의 거리는 고리의 크기와 밝기로도 알리지 않는다.
    if(e.boss&&state.hidden)sight='veil'
    mark.show(sight,sight==='veil'?60:state.range)
    effects(state.shots,dt,e.boss?e:null)
    warnings.draw(state,bossRules,place?.towers??[],dt)
    sparks.tick(dt)
    const angle=Math.atan2(e.x-x,z-e.z),dx=Math.sin(angle),dz=-Math.cos(angle)
    const lift=Math.min(15,Math.max(-5,y-e.y)*.35+back*.57)
    if(e.boss)bossCamera(camera,state.unit,e,dx,dz,W<H)
    else{
      camera.position.set(x-dx*back,y+lift,z-dz*back)
      camera.lookAt(x+dx*7,y+3.7+(e.y-y)*Math.min(.44,7/Math.max(1,state.range)),z+dz*7)
    }
    if(jolt){camera.translateX(jolt.x);camera.translateY(jolt.y)}
    aim.position.set(e.x,e.y+(e.boss?e.height/2:2.65),e.z)
    aim.quaternion.copy(camera.quaternion)
    aim.scale.setScalar(sight==='veil'?state.range/60:Math.max(e.boss?e.height/5.3:1,state.range/60))
    camera.updateMatrixWorld()
    for(const u of all)puppet(u.slot).look(camera,dt)
    towers.reveal(camera.position,state.unit)
    renderer.render(scene,camera)
    return {marks:threats(state,camera,angle),label:label(sight)}
  }
  // 나중에 나올 로봇도 미리 한 번 그려 교체할 때 끊기지 않게 한다.
  function field(next){
    lineup=next
    warnings.flash=0
    flights.clear()
    if(next[3]){
      const opponent=puppet(1)
      regularOpponent??=opponent.actor
      opponent.use(next[3])
    }else if(regularOpponent){
      puppets[1].use(regularOpponent)
      regularOpponent=null
    }
    puppets[0].use(next[0])
    const waiting=[...new Set(next.slice(0,3))].filter(a=>a!==next[0]).map(a=>a.body)
    if(!waiting.length)return
    const eye=new T.PerspectiveCamera(50,1,.3,100)
    eye.position.set(0,3,14);eye.lookAt(0,2.6,0)
    for(const body of waiting)scene.add(body)
    renderer.render(scene,eye)
    for(const body of waiting)scene.remove(body)
  }
  field(actors)
  function hold(slot,ticks){puppet(slot).hold.add(ticks)}
  function calm(){for(const p of puppets)p?.hold.reset();sparks.reset()}
  return {fire:e=>warnings.fire(e),spark:p=>sparks.add(p),render,field,hold,calm,memory:renderer.info.memory}
}
