import * as T from '../../t.js'
import {prepareArena} from './arena.js'
import {partition} from './partition.js'
import {sides} from './motion.js'

const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const paintTile=s=>s.replace('varying vec2 vMapUv;', 'centroid varying vec2 vMapUv;')
const V=T.Vector3
function material(image){
  const tex=new T.Texture(image)
  tex.colorSpace=T.SRGBColorSpace
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.flipY=false;tex.generateMipmaps=false;tex.needsUpdate=true
  const paint=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide})
  paint.onBeforeCompile=s=>{
    // An MSAA edge must sample the UV within this triangle's atlas tile.
    s.vertexShader=s.vertexShader.replace('#include <uv_pars_vertex>',paintTile(T.ShaderChunk.uv_pars_vertex))
    s.fragmentShader=s.fragmentShader.replace('#include <uv_pars_fragment>',paintTile(T.ShaderChunk.uv_pars_fragment))
      .replace('#include <opaque_fragment>','if(!gl_FrontFacing) outgoingLight=vec3(0.014,0.022,0.031);\n#include <opaque_fragment>')
  }
  return paint
}
const links=[['root','chest'],['chest','head'],['chest','pack']]
for(const s of sides)links.push(['chest','arm'+s],['arm'+s,'fore'+s],['fore'+s,'hand'+s],['root','thigh'+s],['thigh'+s,'shin'+s],['shin'+s,'foot'+s],['pack','wing'+s],['root','skirt'+s])
export async function scene(data,$){
  const {rig}=data,H=rig.height
  const f=new Float32Array(await new Response(new Blob([bytes(data.mesh)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const parts=partition(f,bytes(data.map),rig.keys)
  const img=new Image();img.src='data:image/webp;base64,'+data.atlas;await img.decode()
  const main=$('model'),marks=$('marks'),stage=$('stage'),ctx=marks.getContext('2d')
  const R=new T.WebGLRenderer({canvas:main,alpha:true,antialias:true})
  const arena=prepareArena(R,$('fight'))
  const world=new T.Scene(),actor=new T.Group(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,20)
  const paint=material(img),plain=new T.MeshStandardMaterial({color:0xbbcbd3,roughness:.74,side:T.DoubleSide})
  const meshes=[]
  parts.forEach(({id,position,normal,uv},i)=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(position,3))
    g.setAttribute('normal',new T.BufferAttribute(normal,3))
    g.setAttribute('uv',new T.BufferAttribute(uv,2))
    const mesh=new T.Mesh(g,paint)
    const color=new T.Color().setHSL((i*.618+.045)%1,.66,.57,T.SRGBColorSpace)
    const label=new T.MeshStandardMaterial({color,roughness:.72,side:T.DoubleSide})
    mesh.matrixAutoUpdate=false
    actor.add(mesh);meshes.push({mesh,id,photo:paint,plain,parts:label})
  })
  const jointMaterial=new T.MeshStandardMaterial({color:0x364654,roughness:.65,metalness:.25})
  for(const [id,size] of Object.entries(rig.covers)){
    const ball=new T.IcosahedronGeometry(1,id.startsWith("shin") ? 1 : 0)
    ball.scale(...size);ball.translate(...rig.pins[id])
    const mesh=new T.Mesh(ball,jointMaterial)
    mesh.matrixAutoUpdate=false
    actor.add(mesh);meshes.push({mesh,id,joint:true})
  }
  world.add(actor,new T.HemisphereLight(0xeafaff,0xa6acb5,1.38))
  for(const [x,y,z,color,power] of [[-4,6,4,0xfff7ed,2.25],[3,4,-3,0xacf3ff,2.35],[3,0,1,0xe0fdff,.54]]){
    const light=new T.DirectionalLight(color,power);light.position.set(x,y,z);world.add(light)
  }
  const grid=new T.GridHelper(12*H*rig.stride,48,0x92bbc3,0x92bbc3)
  grid.position.y=rig.ground;grid.material.transparent=true;grid.material.opacity=.18
  world.add(grid)
  const shadows=sides.map(()=>{
    const material=new T.ShaderMaterial({transparent:true,depthWrite:false,
     vertexShader:'varying vec2 p; void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
     fragmentShader:'varying vec2 p; void main(){gl_FragColor=vec4(.0,.022,.034,.67*pow(max(0.,1.-dot(p,p)),2.));}'})
    const shadow=new T.Mesh(new T.PlaneGeometry(.29*H,.45*H),material)
    shadow.rotation.x=-Math.PI/2;world.add(shadow);return shadow
  })
  let w=0,h=0
  function resize(){
    if(main.clientWidth===w&&main.clientHeight===h)return
    w=main.clientWidth;h=main.clientHeight
    const d=Math.min(2,devicePixelRatio||1)
    R.setPixelRatio(d);R.setSize(w,h,false)
    marks.width=w*d;marks.height=h*d;ctx.setTransform(d,0,0,d,0,0)
  }
  function coord(v){
    const p=v.clone().project(camera)
    return [(p.x+1)*.5*w,(1-p.y)*.5*h]
  }
  function line(a,b,color,width=2){
    ctx.beginPath();ctx.moveTo(...coord(a));ctx.lineTo(...coord(b))
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  function ring(p,r,color,fill){
    ctx.beginPath();ctx.arc(...coord(p),r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()
    ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke()
  }
  return function draw({matrices,feet,advance},view,report){
    resize()
    for(const item of meshes){
      const {id,mesh}=item
      mesh.matrix.copy(matrices[id]);mesh.matrixWorldNeedsUpdate=true
      if(item.joint)mesh.visible=view.cover
      else mesh.material=item[view.style]
    }
    const {yaw,elev,zoom}=view
    const half=H*.642/zoom*Math.max(1,.79*h/w)
    camera.top=half;camera.bottom=-half;camera.right=half*w/h;camera.left=-camera.right
    const center=new V(0,rig.ground+H*(.49+view.pan),.012)
    camera.position.set(3*Math.sin(yaw)*Math.cos(elev),3*Math.sin(elev),3*Math.cos(yaw)*Math.cos(elev)).add(center)
    camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld()
    grid.position.z=-advance
    sides.forEach((s,i)=>{
      const p=feet[s].end
      shadows[i].position.set(p.x,rig.ground+.001,p.z+.035)
      shadows[i].scale.setScalar(feet[s].planted?1:.64)
    })
    arena(actor,yaw,rig.ground,H)
    if($('dialog').open)$('large').getContext('2d').drawImage($('fight'),0,0)
    R.render(world,camera)
    ctx.clearRect(0,0,w,h)
    const point=(p,id)=>new V(...p).applyMatrix4(matrices[id])
    if(view.pins){
      const pin=id=>point(rig.pins[id],id)
      for(const [a,b] of links){
        line(pin(a),pin(b),'#03182099',4);line(pin(a),pin(b),'#7cfbdd',1.8)
      }
      for(const id in rig.pins)ring(pin(id),4,'#82ffe5','#0c262b')
    }
    if(view.warn){
      const {gap,collision}=report
      const u=point(gap.p,gap.a),v=point(gap.p,gap.b)
      line(u,v,'#30210e',6);line(u,v,'#ffcd69',3)
      for(const p of [u,v])ring(p,4,'#ffcd69','#23170a')
      for(const hit of collision)ring(new V(...hit.point),hit.adjacent?4:9,'#ff716f','#dc27355e')
    }
    for(const s of sides)if(feet[s].planted){
      const p=feet[s].end.clone();p.y=rig.ground
      ring(p,view.warn?6:3,'#77ffe4','#0d352f')
    }
  }
}
