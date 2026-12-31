import * as T from '../../t.js'
import {cutParts} from './cut.js'

// 경계 UV마다 별도로 읽어 서로 다른 사진 조각 사이를 가로질러 샘플하지 않는다.
function rimColors(parts,image){
  const samples=new Set()
  function collect(v){
    if(v.rim)v.rim.forEach(collect)
    else if(v.a){collect(v.a);collect(v.b)}
    else samples.add(v)
  }
  for(const {cap} of parts)cap.forEach(collect)
  if(!samples.size)return
  let pixels
  if(image?.width&&image?.height){
    const canvas=document.createElement('canvas')
    canvas.width=Math.min(2048,samples.size);canvas.height=Math.ceil(samples.size/canvas.width)
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const pixel=(t,n)=>Math.max(0,Math.min(n-1,Math.floor(t*n)))
    let i=0
    for(const {u,v} of samples){
      ctx.drawImage(image,pixel(u,image.width),pixel(v,image.height),1,1,i%canvas.width,Math.floor(i/canvas.width),1,1)
      i++
    }
    pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data
  }
  let i=0
  for(const v of samples){
    v.color=pixels?.[i+3]?new T.Color().setRGB(pixels[i]/255,pixels[i+1]/255,pixels[i+2]/255,T.SRGBColorSpace).multiplyScalar(.77):new T.Color(.25,.25,.25)
    i+=4
  }
}

function color(v){
  if(v.color)return v.color
  if(v.a)return v.color=color(v.a).clone().lerp(color(v.b),v.t)
  return v.color=v.rim.reduce((c,a)=>c.add(color(a)),new T.Color(0)).multiplyScalar(1/v.rim.length)
}

export function jointMeshes(packed,labels,rig,image,paint,manual,sight){
  const parts=cutParts(packed,labels,rig,manual)
  rimColors(parts,image)
  const pieces=[],extras=[]
  let fill
  for(const {id,position,normal,uv,face,cap} of parts){
    const g=new T.BufferGeometry()
    for(const [name,arr] of Object.entries({position,normal,uv}))
      g.setAttribute(name,new T.BufferAttribute(arr,name==='uv'?2:3))
    // 잘린 조각도 원래 면이 보였던 사진을 물려받는다.
    if(sight)g.setAttribute('sight',new T.BufferAttribute(Float32Array.from(face,f=>sight[f]),1))
    pieces.push({id,mesh:new T.Mesh(g,paint)})
    if(!cap.length)continue
    const end=new T.BufferGeometry(),xyz=[],rgb=[]
    for(const v of cap){
      color(v)
      xyz.push(v.p.x,v.p.y,v.p.z)
      rgb.push(v.color.r,v.color.g,v.color.b)
    }
    end.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    end.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    fill??=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
    extras.push({id,mesh:new T.Mesh(end,fill)})
  }
  return {pieces,extras}
}
