import * as T from './t.js'
import {forge} from './forge.js'

// Small depth buffer for browsers without WebGL. Reuse the same meshes and
// camera as the hardware path, but cap the number of shaded pixels.
export function raster(root,size=400){
 const bytes=new Uint8ClampedArray(size*size*4),zbuf=new Float32Array(size*size)
 const normal=new T.Vector3(),matrix=new T.Matrix3(),point=new T.Vector3()
 function paint(viewHeight=1460){
  root.updateMatrixWorld(true)
  bytes.fill(0);zbuf.fill(-Infinity)
  const scale=size/viewHeight
  const xyz=new Float32Array(9)
  root.traverseVisible(o=>{
   if(!o.isMesh)return
   o.projectSkin?.()
   const {position:p,color:c,normal:n}=o.geometry.attributes
   const tex=o.material.map?.image,uv=o.geometry.attributes.uv
   const blend=o.viewBlend?.value||0,fade=o.viewFallback?.value||0
   const alt=o.geometry.attributes.alternateUv,base=o.geometry.attributes.fallbackUv
   matrix.getNormalMatrix(o.matrixWorld)
   for(let i=0;i<p.count;i+=3){
    normal.fromBufferAttribute(n,i).applyMatrix3(matrix).normalize()
    if(!tex&&normal.z<=0)continue
    for(let k=0;k<3;k++){
     point.fromBufferAttribute(p,i+k).applyMatrix4(o.matrixWorld)
     xyz[k*3]=size*.5+point.x*scale
     xyz[k*3+1]=size*.5-(point.y-565)*scale
     xyz[k*3+2]=point.z
    }
    const [a,b,d,e,f,h,j,l,m]=xyz
    const den=(f-l)*(a-j)+(j-e)*(b-l)
    if(Math.abs(den)<.001)continue
    const light=.45+.75*Math.max(0,-normal.x*.46+normal.y*.69+normal.z*.55)
    const red=255*(c.getX(i)*light)**.45,green=255*(c.getY(i)*light)**.45,blue=255*(c.getZ(i)*light)**.45
    const left=Math.max(0,Math.floor(Math.min(a,e,j))),right=Math.min(size,Math.ceil(Math.max(a,e,j)))
    const top=Math.max(0,Math.floor(Math.min(b,f,l))),bottom=Math.min(size,Math.ceil(Math.max(b,f,l)))
    for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
     const u=((f-l)*(x+.5-j)+(j-e)*(y+.5-l))/den
     const v=((l-b)*(x+.5-j)+(a-j)*(y+.5-l))/den
     if(u<0||v<0||u+v>1)continue
     const depth=u*d+v*h+(1-u-v)*m,id=y*size+x
     if(depth<=zbuf[id])continue
     zbuf[id]=depth;const q=id*4
     if(tex){
     const tx=u*uv.getX(i)+v*uv.getX(i+1)+(1-u-v)*uv.getX(i+2)
     const ty=u*uv.getY(i)+v*uv.getY(i+1)+(1-u-v)*uv.getY(i+2)
     const off=4*(Math.floor(ty*tex.height)*tex.width+Math.floor(tx*tex.width))
     const level=(u*c.getX(i)+v*c.getX(i+1)+(1-u-v)*c.getX(i+2))**.45
     if(blend||fade){
      let j=off,baseOff=off
      if(blend){
       const sx=u*alt.getX(i)+v*alt.getX(i+1)+(1-u-v)*alt.getX(i+2)
       const sy=u*alt.getY(i)+v*alt.getY(i+1)+(1-u-v)*alt.getY(i+2)
       j=4*(Math.floor(sy*tex.height)*tex.width+Math.floor(sx*tex.width))
      }
      if(fade){
       const sx=u*base.getX(i)+v*base.getX(i+1)+(1-u-v)*base.getX(i+2)
       const sy=u*base.getY(i)+v*base.getY(i+1)+(1-u-v)*base.getY(i+2)
       baseOff=4*(Math.floor(sy*tex.height)*tex.width+Math.floor(sx*tex.width))
      }
      for(let m=0;m<3;m++){
       const a=tex.data[off+m],b=tex.data[j+m],c=tex.data[baseOff+m]
       bytes[q+m]=Math.sqrt((a*a*(1-blend)+b*b*blend)*(1-fade)+c*c*fade)*level
      }
     }else for(let m=0;m<3;m++)bytes[q+m]=tex.data[off+m]*level
     bytes[q+3]=255
     continue
    }
    bytes[q]=red;bytes[q+1]=green;bytes[q+2]=blue;bytes[q+3]=255
    }
   }
  })
  return bytes
 }
 return paint
}
export function solidView(renderer,software){
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,1,8000)
 cam.position.z=4000
 const key=new T.DirectionalLight(0xfff5df,2.05),rim=new T.DirectionalLight(0xb9defe,1.95)
 key.position.set(-4,7,6);rim.position.set(6,4,-4)
 scene.add(new T.HemisphereLight(0xeef7ff,0x8a92a9,1.74),key,rim)
 const pivot=new T.Group();scene.add(pivot)
 let cache,unit,paint,buffer,canvas
 function draw(cfg,pose,g,d,height,playing){
  if(cache!==cfg){
   const sameBody=unit&&cfg.links&&cache.links!==cfg.links&&Object.keys(cache).length===Object.keys(cfg).length&&Object.keys(cfg).every(k=>k==='links'||cfg[k]===cache[k])
   if(!sameBody||!unit.reviseLinks(cfg.links)){
    if(unit){pivot.remove(unit.root);unit.dispose()}
    unit=forge(cfg);pivot.add(unit.root)
   }
   cache=cfg
  }
  unit.update(pose)
  pivot.rotation.x=playing?.41:.065
  if(software){
   if(!canvas){
    canvas=document.createElement('canvas');canvas.width=canvas.height=384
    buffer=canvas.getContext('2d');paint=raster(pivot,384)
   }
   const span=pose.state.debris?2600:(cfg.fit?.turn||cfg.fit?.type==='long')?1920:1680,k=height/1168
   buffer.putImageData(new ImageData(paint(span),384,384),0,0)
   g.drawImage(canvas,-span*.5*k,-(565+span*.5)*k,span*k,span*k)
  }else{
   if(cfg.fit?.multi){
    pivot.updateMatrixWorld(true)
    pivot.traverseVisible(o=>o.projectSkin?.())
   }
   const mat=g.getTransform(),k=1168/(height*mat.a)
   cam.left=-mat.e*k;cam.right=(g.canvas.width-mat.e)*k
   cam.top=mat.f*k;cam.bottom=(mat.f-g.canvas.height)*k;cam.updateProjectionMatrix()
   renderer.autoClear=!playing
   if(playing)renderer.clearDepth()
   renderer.render(scene,cam)
   renderer.autoClear=true
  }
  // Project transient exhaust and muzzle flashes through the same view.
  const f=pose.state
  if(f.dash>.05||f.recoil>.03){
   const v=new T.Vector3(),k=height/1168
   for(const id of ['foot1','foot-1','fist-1']){
    const gun=id.startsWith('fist'),alpha=gun?f.recoil*f.aim:f.dash
    if(alpha<.03)continue
    if(!unit.pieces[id])continue
    unit.pieces[id].localToWorld(v.set(0,gun?-70:-62,gun?20:-63))
    g.save();g.translate(v.x*k,-v.y*k);g.globalAlpha=alpha;g.fillStyle='#a7fff7'
    if(gun){g.beginPath();g.arc(0,0,32*k,0,7);g.fill()}
    else{g.beginPath();g.moveTo(-21*k,0);g.lineTo(0,156*k);g.lineTo(21*k,0);g.fill()}
    g.restore()
   }
  }
 }
 return draw
}
