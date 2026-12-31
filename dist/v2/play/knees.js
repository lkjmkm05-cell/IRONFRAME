import {Vector3,Box3,BufferAttribute,BufferGeometry,Color,Mesh,MeshBasicMaterial,DoubleSide,SRGBColorSpace} from '../../t.js'
import {boundaries} from '../rig-trial/partition.js'

// A rigid shingled socket spans the two raw cut edges. Its cross section comes
// from their common vertices and it rotates with the calf, never the femur.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const mean=(a,b)=>.5*(a+b)
function samples(part,center,size) {
  const {position:p,uv}=part, list=[]
  for(let i=0;i<p.length;i+=9){
    const y=(p[i+1]-center.y)/size.z
    if(Math.abs(y)>.55)continue
    const x=(p[i]-center.x)/size.x,z=(p[i+2]-center.z)/size.z
    const a=i/3*2
    const u=(uv[a]+uv[a+2]+uv[a+4])/3,v=(uv[a+1]+uv[a+3]+uv[a+5])/3
    list.push({x,z,u,v})
  }
  return list
}
function palette(parts,image,c,size){
  const neutral=new Color(.6,.6,.6)
  if(!image||!image.width||!image.height)return [neutral,neutral,neutral]
  const taps=parts.flatMap(p=>samples(p,c,size))
  const colorSamples=[[],[],[]]
  // Read a compact swatch, not a full-resolution copy of the atlas.
  const N=Math.min(300,taps.length)
  if(!N)return [neutral,neutral,neutral]
  const canvas=document.createElement('canvas')
  canvas.width=N;canvas.height=1
  const ctx=canvas.getContext('2d')
  const sectors=[]
  for(let i=0;i<N;i++){
    const {x,z,u,v}=taps[Math.floor(i*taps.length/N)]
    ctx.drawImage(image,Math.floor(u*image.width),Math.floor(v*image.height),1,1,i,0,1,1)
    sectors.push(z>.33?1:(x<0?0:2))
  }
  const values=ctx.getImageData(0,0,N,1).data
  sectors.forEach((k,i)=>{
    const n=i*4,r=values[n],g=values[n+1],b=values[n+2]
    if(values[n+3])colorSamples[k].push({l:r+2*g+b,c:new Color().setRGB(r/255,g/255,b/255,SRGBColorSpace)})
  })
  return colorSamples.map(list=>{
    if(!list.length)return neutral
    list.sort((a,b)=>a.l-b.l)
    const mid=list.slice(Math.floor(list.length*.49),Math.ceil(list.length*.78))
    return mid.reduce((sum,v)=>sum.add(v.c),new Color(0)).multiplyScalar(1/mid.length)
  })
}
const ring=[
  [-.76,1.05],[-.44,1.14],[.44,1.14],[.76,1.05],
  [.98,.76],[1.04,.15],[.94,-.56],[.56,-.93],
  [-.56,-.93],[-.94,-.56],[-1.04,.15],[-.98,.76]
]
function cover(bounds,pin,colors){
  const center=bounds.getCenter(new Vector3()),size=bounds.getSize(new Vector3())
  const X=size.x*.5,Z=size.z*.5
  const levels=[
    [-.29,.83,.65],
    [-.09,1.03,.77],
    [ .22,1.04,1.08],
    [ .52,.95,1.26],
    [ .64,.76,1.39]
  ]
  const vertices=[],rgb=[]
  const rings=levels.map(([h,scale,shade])=>ring.map(([x,z])=>{
    const t=clamp(z,-.7,1)
    // Taper the sides into the thigh. A stepped central ridge covers the
    // exposed front rim while leaving the textured shin visible below it.
    const ridge=clamp((z-.71)*2.3,0,1)
    const y=h+(h>0?.18:.09)*t+(h>0?.26:-.08)*ridge
    const d=clamp((t+.6)/1.6,0,1)
    const a=new Vector3(
      pin[0]+.925*(X*x*scale+(center.x-pin[0])*(1+1.1*h)),
      pin[1]+Z*(y>0?.64*y:y),
      center.z+Z*(z*scale+.084*ridge))
    const col=colors[x<0?0:2].clone().lerp(colors[1],d*.75).multiplyScalar(shade)
    return {a,col}
  }))
  function face(u,v,w,shade){
    for(const {a,col} of [u,v,w]){
      vertices.push(...a)
      rgb.push(col.r*shade,col.g*shade,col.b*shade)
    }
  }
  const n=ring.length
  for(let i=0;i<n;i++){
    const j=(i+1)%n
    const [x,z]=ring[i], [xx,zz]=ring[j]
    const s=clamp(.78+.34*Math.abs(xx-x)/Math.hypot(xx-x,zz-z)-.20*mean(x,xx),.62,1.24)
    for(let k=0;k<rings.length-1;k++){
      const lo=rings[k],hi=rings[k+1]
      face(lo[i],lo[j],hi[j],s);face(lo[i],hi[j],hi[i],s)
    }
  }
  const top=rings.at(-1),low=rings[0]
  for(let i=1;i<n-1;i++){
    face(top[0],top[i],top[i+1],.89)
    face(low[0],low[i+1],low[i],.55)
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(vertices),3))
  geometry.setAttribute('color',new BufferAttribute(new Float32Array(rgb),3))
  geometry.computeVertexNormals()
  return geometry
}

export function finishKnees(parts,rig,image){
  const meshes=[]
  for(const s of ['R','L']){
    const id='shin'+s,leg=['thigh'+s,id].map(k=>parts.find(p=>p.id===k))
    if(!leg[0]||!leg[1]||!rig.pins[id])continue
    const seam=boundaries(leg)[0]
    if(!seam||seam.points.length<4)continue
    const bounds=new Box3().setFromPoints(seam.points.map(x=>new Vector3(...x)))
    const extent=bounds.getSize(new Vector3())
    if(extent.x<=0||extent.z<=0)continue
    // 실제 프라모델은 무릎 장갑의 폭이 관절보다 넓다. 덮개는 장갑 안쪽에 숨긴다.
    if(rig.anatomy)bounds.expandByVector(new Vector3(-.17*extent.x,0,-.17*extent.z))
    const colors=palette(leg,image,bounds.getCenter(new Vector3()),extent)
    const geometry=cover(bounds,rig.pins[id],colors)
    const mesh=new Mesh(geometry,new MeshBasicMaterial({vertexColors:true,side:DoubleSide}))
    mesh.matrixAutoUpdate=false
    meshes.push({id,mesh})
  }
  return meshes
}
