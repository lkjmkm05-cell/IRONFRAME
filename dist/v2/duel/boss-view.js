import * as T from '../../t.js'
import {beamEnd} from '../combat/boss.js'

// The stripes use metres in the arena, so they keep their spacing on a long
// beam. Ordinary depth testing lets the towers and robots occlude them.
export class Warnings {
  constructor(scene){
    const tile=document.createElement('canvas')
    tile.width=tile.height=64
    const g=tile.getContext('2d')
    g.fillStyle='#ffffff38';g.fillRect(0,0,64,64)
    g.strokeStyle='#ffffffd0';g.lineWidth=14
    for(let i=-64;i<=64;i+=64){g.beginPath();g.moveTo(i,0);g.lineTo(i+64,64);g.stroke()}
    this.map=new T.CanvasTexture(tile)
    this.map.wrapS=this.map.wrapT=T.RepeatWrapping
    this.fill=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,map:this.map,fog:false})
    this.mesh=new T.Mesh(new T.PlaneGeometry(),this.fill)
    this.mesh.visible=false
    this.mesh.rotation.order='YXZ'
    this.mesh.rotation.x=-Math.PI/2
    scene.add(this.mesh)
    this.beam=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({color:0xffeed0,transparent:true,opacity:.9,depthWrite:false}))
    this.beam.visible=false
    scene.add(this.beam)
  }
  shape(kind,r){
    if(this.r===r&&kind===this.kind)return
    this.r=r;this.kind=kind
    const m=this.mesh
    m.geometry.dispose()
    if(kind==='fan'){
      const a=r.fan.angle_deg*Math.PI/180
      m.geometry=new T.CircleGeometry(1,32,Math.PI/2-a/2,a)
    }else if(kind==='slam')m.geometry=new T.CircleGeometry(1,80)
    else m.geometry=new T.PlaneGeometry(1,1).translate(0,.5,0)
  }
  draw(state,r,towers,dt){
    const b=state.enemy,a=b.warning,m=this.mesh
    const pulse=b.release?.kind==='slam'&&b.release.age<16
    m.visible=(!!a||pulse)&&!state.result
    if(!b.boss||state.result)this.flash=0
    this.flash=Math.max(0,(this.flash||0)-dt)
    this.beam.visible=!!this.flash
    this.beam.material.opacity=Math.min(1,this.flash*7)
    if(!m.visible)return
    if(pulse){
      this.shape('slam',r)
      const radius=r.slam.radius_m
      m.position.set(b.x,.1,b.z)
      m.scale.set(radius,radius,1)
      this.fill.color.setHex(0xff5328)
      this.fill.opacity=1-b.release.age/16
      return
    }
    this.shape(a.kind,r)
    const {dir,kind}=a
    m.position.set(b.x,.095,b.z)
    m.rotation.y=Math.atan2(-dir.x,-dir.z)
    const width=kind==='beam'?r.beam.width_m:kind==='rain'?3:kind==='slam'?r.slam.radius_m:this.range(state,r)
    const end=beamEnd(b,dir,r.beam.range_m,towers)
    const length=kind==='beam'?Math.hypot(end.x-b.x,end.z-b.z):kind==='rain'?this.range(state,r):width
    m.scale.set(width,length,1)
    const disc=kind==='fan'||kind==='slam'
    this.map.repeat.set(width/(disc?2:4),length/(disc?2:4))
    this.fill.color.setHex(a.locked?0xff4422:kind==='rain'?0xff9955:0xffb532)
    this.fill.opacity=.72+.22*Math.cos(a.left*.33)
  }
  range(state,r){
    const {enemy,unit,others}=state
    const target=enemy.target===unit.slot?unit:others?.find(u=>u.slot===enemy.target)??unit
    return Math.max(r.slam.radius_m,Math.hypot(enemy.x-target.x,enemy.z-target.z)+15)
  }
  fire(event){
    if(event.kind!=='beam')return
    const {x,z,end,width}=event
    this.flash=.22
    this.beam.position.set((x+end.x)/2,2.65,(z+end.z)/2)
    this.beam.rotation.y=Math.atan2(end.x-x,end.z-z)
    this.beam.scale.set(width,.8,Math.hypot(x-end.x,z-end.z))
  }
}

// Fit both the pilot's feet and the boss's head inside the vertical field.
// A lateral offset keeps the pilot out of the way at melee range.
export function bossCamera(camera,p,b,dx,dz,portrait){
  const d=Math.hypot(b.x-p.x,b.z-p.z)
  const short=portrait&&camera.aspect>.5
  const back=(portrait?(short?41:31):26)+Math.max(0,14-d)*.4+Math.abs(p.y-b.y)*.8
  const side=Math.max(0,1-d/50)*(portrait?7:10)
  const lift=Math.max(p.y+9,b.y+b.height*.95)
  camera.position.set(p.x-dx*back-dz*side,lift,p.z-dz*back+dx*side)
  const near=Math.hypot(back,side),far=Math.hypot(back+d,side)
  const bottom=Math.max(Math.atan2(lift-p.y,near),Math.atan2(lift-b.y,far))
  const top=Math.min(Math.atan2(lift-p.y-5.3,near),Math.atan2(lift-b.y-b.height,far))
  const pitch=Math.min(top+.16,Math.max(top+.128,bottom-(short?.115:.245)))
  const follow=Math.min(d*.52,8)
  camera.lookAt(p.x+dx*follow,lift-Math.tan(pitch)*Math.hypot(back+follow,side),p.z+dz*follow)
}
