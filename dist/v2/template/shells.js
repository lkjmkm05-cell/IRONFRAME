import {section} from '../../forge.js'
import {photoMesh} from '../../photo-mesh.js'
import {outline,isolate} from '../../contour.js'
import {shells} from '../../silhouette.js'
import {ShapeUtils,Vector2} from '../../t.js'

const unit=x=>Math.min(1,Math.max(0,x))
const mix=(a,b,f)=>a+(b-a)*f
const mid=(a,b)=>a.map((v,i)=>(v+b[i])*.5)
const directions=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)])
function builder(id){
  const xyz=[],flags=[]
  return {
    triangle(a,b,c,estimate=false){
      const f=Number(estimate)
      xyz.push(...a,...b,...c)
      flags.push(f,f,f)
    },
    finish(){
      return {id,position:new Float32Array(xyz),flag:new Uint8Array(flags)}
    }
  }
}

// Fit a convex cross section by measuring support planes in 16 directions.
// A separate row may therefore be narrow at the wrist and wide at the cuff.
function ring(points,y,step){
  const limits=directions.map(([u,v])=>{
    let d=-Infinity
    for(const [x,z] of points)d=Math.max(d,x*u+z*v)
    return d+step*.42
  })
  const x=(limits[0]-limits[8])/2,z=(limits[4]-limits[12])/2
  return directions.map(([u,v])=>{
    let r=Infinity
    for(let i=0;i<directions.length;i++){
      const [a,b]=directions[i],cos=u*a+v*b
      if(cos>1e-6)r=Math.min(r,(limits[i]-x*a-z*b)/cos)
    }
    r=Math.max(step*.5,r)
    return [x+u*r,y,z+v*r]
  })
}

export function loft(slot,rows,step){
  const part=builder(slot.id),n=directions.length
  // The last occupied sole slice can be a single toe. Measure the lower
  // band as a footprint so the flat contact face has real photo support.
  const sole=slot.id.startsWith('foot')
  const count=Math.max(3,Math.ceil(rows.length/2))
  const rings=[],flags=[]
  for(let k=0;k<count;k++){
    const i=Math.round((rows.length-1)*k/(count-1))
    const slice=rows[i]
    if(!slice.points.length)continue
    const base=sole&&k===count-1
    const support=base?rows.slice(-Math.max(2,Math.ceil(rows.length/5))).flatMap(r=>r.points):slice.points
    const pts=ring(support,slice.y,step)
    const center=pts.reduce((c,p)=>c.map((v,i)=>v+p[i]/n),[0,0,0])
    const bevel=(k===0||k===count-1)?.83:1
    rings.push(pts.map(p=>p.map((v,j)=>mix(center[j],v,bevel))))
    flags.push(base||slice.interpolated)
  }
  if(rings.length<2)return null
  for(let j=0;j<rings.length;j++){
    const a=rings[j],b=rings[j+1]
    const center=a.reduce((c,p)=>c.map((v,i)=>v+p[i]/n),[0,0,0])
    for(let i=0;i<n;i++){
      const m=(i+1)%n
      if(!j)part.triangle(center,a[m],a[i],true)
      if(!b)part.triangle(center,a[i],a[m],true)
      else{
        const est=!!(flags[j]||flags[j+1])
        part.triangle(a[i],a[m],b[i],est)
        part.triangle(a[m],b[m],b[i],est)
      }
    }
  }
  return part.finish()
}

// Thin parts can fork or contain holes. Use the old free-contour gear shell,
// then fit its front and back surfaces to the measured depth at each vertex.
// No legacy helmet, procedural gear or adaptive preset is requested here.
export function panel(slot,rows,step){
  let xmin=Infinity,xmax=-Infinity
  for(const {points} of rows)for(const [x] of points){
    xmin=Math.min(xmin,x);xmax=Math.max(xmax,x)
  }
  const W=Math.round((xmax-xmin)/step)+1,H=rows.length
  const mask=new Uint8Array(W*H)
  const near=new Float32Array(W*H).fill(-Infinity),far=new Float32Array(W*H).fill(Infinity)
  rows.forEach(({points},y)=>{
    for(const [x,z] of points){
      const i=y*W+Math.round((x-xmin)/step)
      mask[i]=1
      near[i]=Math.max(near[i],z)
      far[i]=Math.min(far[i],z)
    }
  })
  const connected=isolate(mask,W,H,true)
  const shape=outline(connected,W,H)
  if(!shape)return null
  // Ease only sub-grid stair steps, keeping extrema and long edges.
  for(const loop of shape.paths){
    const original=loop.slice()
    for(let i=0;i<loop.length;i++){
      const a=original[(i+loop.length-1)%loop.length],b=original[(i+1)%loop.length]
      loop[i]=original[i].map((v,k)=>{
        const r=320/shape.box[k+2]
        return v+Math.max(-r,Math.min(r,(a[k]+b[k]-2*v)*.23))
      })
    }
  }
  const groups=shells(shape.paths)
  if(!groups.length||!groups.every(({loop,holes})=>{
    const vec=path=>path.map(p=>new Vector2(...p))
    return ShapeUtils.triangulateShape(vec(loop),holes.map(vec)).length>0
  }))return null
  const [l,t,w,h]=shape.box
  // Only consume the closed topology of the legacy shell. Its temporary
  // normalised coverage map is discarded before the 9-view colour pass.
  const rgba=new Uint8Array(W*H*4)
  connected.forEach((b,i)=>{rgba[i*4+3]=b*255})
  shape.skin={W,H,rgba,flip:false}
  const mesh=photoMesh('gear',0,{form:'free',shape},w,h,1)
  if(!mesh)return null
  const pos=mesh.geometry.attributes.position.array
  const part=builder(slot.id)
  function fit([u,v,side]){
    const x=u+w/2+l-.5,y=t-v-.5
    let front=0,back=0,total=0
    for(let j=Math.max(0,Math.floor(y)-2);j<=Math.min(H-1,Math.ceil(y)+2);j++){
      for(let i=Math.max(0,Math.floor(x)-2);i<=Math.min(W-1,Math.ceil(x)+2);i++){
        const p=j*W+i
        if(!connected[p])continue
        const weight=1/(1+(x-i)**2+(y-j)**2)
        front+=near[p]*weight;back+=far[p]*weight;total+=weight
      }
    }
    if(!total)return null
    const thickness=(front-back)/total+step
    const depth=(front+back)/(2*total)
    const edge=section(shape,unit(-v/h))
    return [xmin+x*step,rows[0].y-y*step,depth+side*thickness*(.44+edge*.06)]
  }
  let lost=false
  function face(a,b,c,depth=0){
    const rim=a[2]!==b[2]||a[2]!==c[2]

    if(depth<levels){
      const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a)
      face(a,ab,ca,depth+1);face(ab,b,bc,depth+1)
      face(bc,c,ca,depth+1);face(ab,bc,ca,depth+1)
      return
    }
    const p=fit(a),q=fit(b),r=fit(c)
    if(!p||!q||!r){lost=true;return}
    part.triangle(p,q,r,rim)
  }
  // All faces in this shell must have identical edge sampling. Otherwise
  // fitting the new depths creates T-junctions along long contour edges.
  const levels=pos.length/9<=550?2:pos.length/9<=2200?1:0
  for(let i=2;i<pos.length;i+=3)pos[i]=Math.sign(pos[i])
  for(let i=0;i<pos.length;i+=9)face(pos.slice(i,i+3),pos.slice(i+3,i+6),pos.slice(i+6,i+9))
  mesh.material.map.dispose()
  mesh.material.dispose()
  mesh.geometry.dispose()
  return lost?null:part.finish()
}
