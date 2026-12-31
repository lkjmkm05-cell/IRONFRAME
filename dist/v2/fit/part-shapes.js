import {Box3,Matrix4,Vector3} from '../../t.js'
import {distanceField} from '../auto9/orbit.js'
import {surfaceNets} from '../reconstruction/surface-nets.js'
import {simplify} from '../reconstruction/simplify.js'
import {sharpen} from '../reconstruction/sharpen.js'
import {checkSurface} from '../auto9/components.js'
import {layout,shapedRobot} from './shape.js'
import {surfaces,renderView} from './project.js'

import {neckMesh} from './shape-parts.js'
import {motionSafe,partColors} from './part-check.js'

const point=new Vector3()
const identity=new Matrix4()
const pop=bits=>{
  let count=0
  for(;bits;bits&=bits-1)count++
  return count
}

export function sceneFor({rig,matrices,images},values){
  const local=layout(rig.pins,values)
  const world=matrices.head.clone().multiply(local.head.invert())
  const model=shapedRobot(values)
  const rows=[]
  for(const [id,group] of Object.entries(model.parts)){
    group.updateMatrixWorld(true)
    for(const mesh of group.children){
      const [row]=surfaces({[id]:{children:[mesh]}})
      const [x,y,z]=group.position
      for(let i=0;i<row.points.length;i+=3){
        row.points[i]+=x
        row.points[i+1]+=y
        row.points[i+2]+=z
      }
      rows.push({...row,mesh,box:new Box3().setFromObject(mesh,true)})
    }
  }
  return {...model,rows,images:images.map(view=>({
    ...view,matrix:new Matrix4().fromArray(view.matrix).multiply(world).elements
  }))}
}

function prepared(image){
  const scale=Math.min(1,512/Math.max(image.width,image.height))
  const width=Math.round(image.width*scale),height=Math.round(image.height*scale)
  const mask=new Uint8Array(width*height)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=Math.floor((x+.5)*image.width/width),v=Math.floor((y+.5)*image.height/height)
    mask[x+y*width]=image.mask[u+v*image.width]
  }
  return {...image,width,height,mask,distance:distanceField(mask,width,height)}
}
const draw=(rows,view)=>renderView(rows,Object.fromEntries(rows.map(({id})=>[id,identity])),view).depth

export function evidence(scene,original,excluded=original){
  const keep=scene.rows.filter(row=>!excluded.includes(row))
  return scene.images.map(image=>{
    const view=prepared(image)
    return {...view,body:draw(keep,view),base:draw(original,view)}
  })
}

function project(x,y,z,{matrix:m,width,height}){
  const w=m[3]*x+m[7]*y+m[11]*z+m[15]
  if(w<=0)return [-1,0]
  const px=Math.floor(width*.5*(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/w))
  const py=Math.floor(height*.5*(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/w))
  return [px>=0&&px<width&&py>=0&&py<height?px+py*width:-1,w]
}

// 바뀐 화소만 비교하되 깊이상 앞에 나온 부품만 점수를 낸다.
export function compare(views,candidate=[],kind='replace'){
  let gain=0,area=0,improved=0,visible=0
  for(const view of views){
    const next=candidate.length?draw(candidate,view):null
    let a=0,g=0,seen=0
    for(let i=0;i<view.mask.length;i++){
      const body=view.body[i],base=view.base[i],part=next?.[i]??0
      if(base>body||part>body)seen++
      const before=base>0&&!body,after=part>0&&!body
      if(before===after)continue
      a++
      if(Math.abs(view.distance[i])<1.5)continue
      g+=after===Boolean(view.mask[i])?1:-1
    }
    area+=a
    gain+=g
    if(seen>=30)visible++
    if(g>=10&&g>=a*.12)improved++
  }
  return {gain,area,improved,visible,pass:visible>=3&&improved>=3&&gain>=Math.max(65,area*(kind==='hide'?.48:.22))}
}

const size=49,plane=size*size,count=size**3
function localGrid(views,{box,anchor,inside,blocked,minStability=.72}){
  const center=box.getCenter(new Vector3()),extent=box.getSize(new Vector3()).toArray().reduce((a,b)=>Math.max(a,b))/2
  const step=2*extent/(size-1)
  const reject=new Uint16Array(count),seen=new Uint16Array(count)
  const seeds=new Uint8Array(count)
  for(let z=1;z<size-1;z++)for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
    const i=x+y*size+z*plane
    point.set(center.x+x*step-extent,center.y+y*step-extent,center.z+z*step-extent)
    if(!box.containsPoint(point)||!inside(point)||blocked(point))continue
    for(const [j,view] of views.entries()){
      const [pixel,w]=project(point.x,point.y,point.z,view),bit=1<<j
      if(pixel<0){reject[i]|=bit;continue}
      const body=view.body[pixel]
      const occluded=body&&1/body<w-.006
      if(view.distance[pixel]<-1.15)reject[i]|=bit
      if(view.mask[pixel]&&!occluded)seen[i]|=bit
    }
    if(anchor(point))seeds[i]=1
  }

  function component(omit=0){
    const active=new Uint8Array(count),queue=new Int32Array(count)
    let tail=0
    for(let i=0;i<count;i++){
      if(reject[i]&~omit)continue
      const votes=pop(seen[i]&~omit)
      if(votes>=3||seeds[i]&&votes>=1)active[i]=1
      if(active[i]&&seeds[i]){active[i]=2;queue[tail++]=i}
    }
    for(let i=0;i<tail;i++){
      const j=queue[i]
      for(const k of [j-1,j+1,j-size,j+size,j-plane,j+plane]){
        if(active[k]!==1)continue
        active[k]=2
        queue[tail++]=k
      }
    }
    return {active,tail,queue}
  }

  const full=component()
  if(full.tail<65)return {reason:'관절에 이어진 형상이 부족함'}
  // 전체에 남은 격자는 생략한 경우에도 남는다. 연결된 격자 수의 비가 IoU다.
  let stability=1
  for(let j=0;j<views.length;j++){
    const reduced=component(1<<j)
    let common=0
    for(let i=0;i<full.tail;i++)if(reduced.active[full.queue[i]]===2)common++
    stability=Math.min(stability,common/(full.tail+reduced.tail-common))
  }
  if(stability<minStability)return {reason:'사진 한 장을 제외하면 모양이 달라짐',stability}
  const field=new Float32Array(count).fill(-1)
  for(let i=0;i<full.tail;i++)field[full.queue[i]]=1
  const raw=surfaceNets(field,{size,extent})
  for(let i=0;i<raw.positions.length;i+=3){
    raw.positions[i]+=center.x
    raw.positions[i+1]+=center.y
    raw.positions[i+2]+=center.z
  }
  return {mesh:checkSurface(raw,step).mesh,step,stability}
}

export function recoverPart(scene,id,views,region,limit){
  const result=localGrid(views,region)
  if(!result.mesh)return result
  const mesh=simplify(sharpen(result.mesh,result.step),limit)
  if(!mesh.indices.length||mesh.indices.length/3>limit)return {reason:'삼각형 한도 또는 형상 검사 실패'}
  const row={id,points:mesh.positions,indices:mesh.indices,screen:new Float64Array(mesh.positions.length)}
  const scores=compare(views,[row])
  if(!scores.pass)return {reason:'기본 부품보다 윤곽 개선이 부족함',...scores}
  const pin=scene.parts[id].position
  const positions=Float32Array.from(mesh.positions,(value,i)=>value-pin.getComponent(i%3))
  return {positions,indices:mesh.indices,pin:pin.toArray(),stability:result.stability,...scores}
}

export function headShape(scene){
  const head=scene.rows.filter(row=>row.id==='head'&&!neckMesh(row.mesh))
  const pin=scene.parts.head.position
  const base=head.reduce((box,row)=>box.union(row.box),new Box3())
  const h=base.max.y-pin.y
  const box=new Box3(new Vector3(-1.22*h,pin.y+.19*h,-1.02*h),new Vector3(1.22*h,pin.y+1.9*h,1.13*h))
  const views=evidence(scene,head)
  const region={
    box,inside:()=>true,blocked:()=>false,
    anchor:p=>p.y<=box.min.y+.05&&Math.hypot(p.x,p.z)<.085
  }
  const result=recoverPart(scene,'head',views,region,2600)
  if(!result.positions)return result
  const contact=scene.rows.filter(row=>row.id==='head'&&neckMesh(row.mesh))
    .reduce((bounds,row)=>bounds.union(row.box),new Box3())
  if(!motionSafe(scene,'head',result,head,contact))return {reason:'목 연결 또는 동작 검사 실패'}
  return {...result,colors:partColors(scene,'head',result,head)}
}


// 충분히 넓게 보이는 원래 부품의 예상 자리에 전경이 남지 않아야 숨긴다.
function absent(views,minArea){
  let confirmed=0
  for(const {base,body,mask,distance} of views){
    let area=0,background=0
    for(let i=0;i<base.length;i++){
      if(!base[i]||body[i])continue
      area++
      if(!mask[i]&&distance[i]<-2)background++
    }
    if(area<minArea)continue
    if(background<area*.78)return false
    confirmed++
  }
  return confirmed>=3
}

export function wingShape(scene){
  for(const id of ['wingL','wingR']){
    const rows=scene.rows.filter(row=>row.id===id)
    const tips=rows.filter(row=>row.mesh.name==='upper-wing'||row.mesh.name==='lower-wing')
    if(!absent(evidence(scene,tips,rows),650))return {state:'기본',reason:'날개 부재가 양쪽에서 확인되지 않음'}
  }
  return {state:'없음',reason:'양쪽 날개 자리가 세 시점 이상에서 배경으로 확인됨'}
}

function showsAddedVolume(views,shape){
  const row={id:'pack',points:Float32Array.from(shape.positions,(v,i)=>v+shape.pin[i%3]),
    indices:shape.indices,screen:new Float64Array(shape.positions.length)}
  let confirmed=0
  for(const view of views){
    const {width:w,height:h,body,mask}=view
    const projected=draw([row],view)
    let foreground=0,background=0
    for(let y=3;y<h-3;y++)for(let x=3;x<w-3;x++){
      const j=y*w+x
      if(!projected[j]||body[j]||body[j-3]||body[j+3]||body[j-3*w]||body[j+3*w])continue
      if(mask[j])foreground++
      else background++
    }
    if(foreground>=20&&foreground>=3*background)confirmed++
  }
  return confirmed>=3
}

export function packAbsence(scene,views=evidence(scene,scene.rows.filter(row=>row.id==='pack'))){
  return absent(views,620)?{state:'없음',reason:'백팩 자리가 세 시점 이상에서 배경으로 확인됨'}:
    {state:'기본',reason:'백팩 부재가 확인되지 않음'}
}

export function packShape(scene){
  const pack=scene.rows.filter(row=>row.id==='pack')
  const views=evidence(scene,pack)
  const absence=packAbsence(scene,views)
  if(absence.state==='없음')return absence
  const pin=scene.parts.pack.position
  const bounds=pack.reduce((box,row)=>box.union(row.box),new Box3())
  const spine=scene.rows.find(row=>row.mesh.name==='spine').box
  const front=spine.min.z+.012
  const width=bounds.getSize(new Vector3()).x
  const box=new Box3(new Vector3(-width*.85,bounds.min.y-.075,front-.43),
    new Vector3(width*.85,bounds.max.y+.23,front))
  const wings=scene.rows.some(row=>row.id.startsWith('wing'))
  const obstacles=scene.rows.filter(row=>row.id!=='pack'&&row.box.intersectsBox(box))
    .map(row=>row.box.clone().expandByScalar(-.018))
  const region={box,
    inside:p=>!wings||Math.abs(p.x)<width*.32||p.z<bounds.min.z-.01,
    blocked:p=>obstacles.some(obstacle=>obstacle.containsPoint(p)),minStability:.62,
    anchor:p=>p.z>=front-.045&&Math.abs(p.x)<.15&&Math.abs(p.y-pin.y)<.14}
  const result=recoverPart(scene,'pack',views,region,2200)
  if(!result.positions)return result
  if(!showsAddedVolume(views,result))return {reason:'기본 몸체 밖에서 백팩의 전경이 세 장에 보이지 않음'}
  if(!motionSafe(scene,'pack',result,pack,spine))return {reason:'등 연결 또는 동작 검사 실패'}
  return {...result,colors:partColors(scene,'pack',result,pack)}
}

// 제품은 사진에 없는 백팩과 날개를 숨기기만 한다. 새 머리와 백팩은 윤곽이 맞아도
// 표면과 색이 기본 부품보다 못해 평가(study)에서만 복원한다.
export function findShapes(projection,values,progress,study=false){
  const scene=sceneFor(projection,values)
  try{
    const shapes={}
    if(study){
      progress?.('머리 모양 확인',0)
      shapes.head=attempt(()=>headShape(scene))
      progress?.('머리 모양 확인',1)
    }
    progress?.('백팩과 날개 확인',0)
    const wing=attempt(()=>wingShape(scene))
    const back=wing.state==='없음'?{...scene,rows:scene.rows.filter(row=>!row.id.startsWith('wing'))}:scene
    const pack=attempt(()=>(study?packShape:packAbsence)(back))
    progress?.('백팩과 날개 확인',1)
    return {...shapes,pack,wing}
  }finally{
    releaseScene(scene)
  }
}

export function releaseScene(scene){
  const materials=new Set()
  for(const row of scene.rows){row.mesh.geometry.dispose();materials.add(row.mesh.material)}
  for(const material of materials)material.dispose()
}

export function attempt(recover){
  try{
    const result=recover()
    return {state:result.positions?'사진 모양':'기본',...result}
  }catch{
    return {state:'기본',reason:'모양 계산 오류'}
  }
}
