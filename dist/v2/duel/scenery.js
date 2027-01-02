// 엄폐물의 모습과 탄이 막힌 자리의 불꽃. 판정은 combat/arena.js가 한다.
import * as T from '../../t.js'
import {meets} from '../combat/arena.js'

// 높이 6m마다 띠를 둘러 거리와 크기를 가늠하게 한다.
function pillar(height){
  const rows=Math.round(height/2),g=new T.CylinderGeometry(1,1,height,28,rows,true).toNonIndexed()
  g.translate(0,height/2,0)
  const at=g.attributes.position,paint=new Float32Array(at.count*3)
  for(let i=0;i<at.count;i+=3){
    const row=Math.floor(Math.min(at.getY(i),at.getY(i+1),at.getY(i+2))/(height/rows)+.01)
    const c=row===0?[.79,.54,.29]:row%3===0?[.5,.67,.74]:row%3===1?[.27,.37,.44]:[.25,.34,.41]
    for(let k=0;k<3;k++)paint.set(c,(i+k)*3)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(paint,3))
  return g
}
export class Towers {
  constructor(arena){
    this.group=new T.Group()
    this.list=arena?.towers??[]
    if(!arena)return
    const shape=pillar(arena.height)
    this.solid=new T.MeshStandardMaterial({vertexColors:true,roughness:.85})
    this.clear=new T.MeshStandardMaterial({vertexColors:true,roughness:.85,transparent:true,opacity:.16,depthWrite:false})
    this.meshes=this.list.map(({x,z,r})=>{
      const mesh=new T.Mesh(shape,this.solid)
      mesh.position.set(x,0,z);mesh.scale.set(r,1,r)
      this.group.add(mesh)
      return mesh
    })
  }
  // 카메라와 내 로봇 사이의 탑만 비친다. 내 로봇 앞의 탑은 상대를 계속 가린다.
  // 여유 0.8m는 기체가 떨어져 있는 1m보다 작아 맞닿은 앞쪽 탑은 걸리지 않는다.
  reveal(eye,unit){
    this.list.forEach((t,i)=>{this.meshes[i].material=meets(eye,unit,[t],.8)<Infinity?this.clear:this.solid})
  }
  dispose(){
    this.meshes?.[0]?.geometry.dispose()
    this.solid?.dispose();this.clear?.dispose()
  }
}
export class Sparks {
  constructor(scene){this.scene=scene;this.pool=[];this.shape=new T.IcosahedronGeometry(1,0)}
  add({x,y,z}){
    let s=this.pool.find(s=>s.age>=1)
    if(!s){
      if(this.pool.length>=24)return
      s={mesh:new T.Mesh(this.shape,new T.MeshBasicMaterial({color:0xffe2a0,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))}
      this.pool.push(s);this.scene.add(s.mesh)
    }
    s.age=0
    s.mesh.position.set(x,y+2.65,z)
  }
  tick(dt){
    for(const s of this.pool){
      s.age=Math.min(1,s.age+dt*5)
      s.mesh.visible=s.age<1
      s.mesh.scale.setScalar(.35+1.1*s.age)
      s.mesh.material.opacity=.9*(1-s.age)
    }
  }
  reset(){for(const s of this.pool){s.age=1;s.mesh.visible=false}}
}
