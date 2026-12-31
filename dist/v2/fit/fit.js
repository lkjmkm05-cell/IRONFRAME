import {Matrix4,Euler} from '../../t.js'
import {createBaseRobotRig} from '../base-robot-rig.js'
import {distanceField} from '../auto9/orbit.js'
import {layout,keys,defaults,dimensions} from './shape.js'
import {fallback} from './result.js'
import {renderView,surfaces} from './project.js'

const alignment=['x','y','z','scale','yaw','pitch','roll']
const variables=[...alignment,...keys]
const n=variables.length
const epsilon=.0001
const initial={x:0,y:0,z:0,scale:1,yaw:0,pitch:0,roll:0,...defaults}

function prepare({mask,width,height,matrix}){
  const factor=Math.min(1,288/Math.max(width,height))
  const w=Math.round(width*factor),h=Math.round(height*factor)
  const target=new Uint8Array(w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=Math.floor((x+.5)*width/w),j=Math.floor((y+.5)*height/h)
    target[y*w+x]=mask[j*width+i]
  }
  // 투영 행렬의 w 행은 촬영 방향이다. 9번이 빠져도 다른 사진을 윗면으로 착각하지 않는다.
  const overhead=Math.abs(matrix[7])>Math.SQRT1_2
  return {width:w,height:h,matrix,overhead,mask:target,field:distanceField(target,w,h)}
}

// 둘레 8장의 카메라는 고정한다. 상대 좌표계에서 기체 전체의 위치·방향·크기를 함께 맞춘다.
// 윗면 카메라는 겹쳐 보는 사진이 적어 정렬 오차가 크다. 몸통 폭이 그 오차를 흡수하지 않도록
// 윗면의 위치 3개와 회전 3개만 기체와 함께 보정한다.
const poseTerms=6,posePrior=3000
export function transforms(bind,r){
  const world=new Matrix4().makeRotationFromEuler(new Euler(r.pitch,r.yaw,r.roll))
    .multiply(new Matrix4().makeScale(r.scale/2,r.scale/2,r.scale/2)).setPosition(r.x,r.y,r.z)
  const parts=layout(bind,r)
  for(const m of Object.values(parts))m.premultiply(world)
  return parts
}

function derivatives(list,parts,variants){
  return list.map(({id})=>{
    const m=parts[id]
    const inv=m.clone().invert(),terms=[]
    for(const [i,v] of variants.entries()){
      if(v[id].equals(m))continue
      const delta=v[id].clone().multiply(inv).elements
      for(let j=0;j<16;j++)delta[j]=(delta[j]-(j%5===0?1:0))/epsilon
      terms.push({i,delta})
    }
    return terms
  })
}

function sample(view,projection,terms,system,limit,pose){
  const {owner,depth}=projection
  const {width:w,height:h,matrix:m,field}=view
  const inv=new Matrix4().fromArray(m).invert().elements
  const row=new Float64Array(n)
  for(let k=w+1;k<owner.length-w-1;k++){
    if(!owner[k]||owner[k-1]&&owner[k+1]&&owner[k-w]&&owner[k+w])continue
    const x=k%w,y=Math.floor(k/w)
    if(x<2||x>=w-2||y<2||y>=h-2)continue
    // 주변 전경의 기울기로 외향 법선을 구한다.
    let nx=0,ny=0
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
      if(owner[k+i+w*j]){nx-=i;ny-=j}
    }
    const norm=Math.hypot(nx,ny)
    if(!norm)continue
    nx/=norm;ny/=norm
    const residual=field[k]-.5*Math.max(Math.abs(nx),Math.abs(ny))
    const weight=1/(1+(residual/limit)**2)
    const d=depth[k],u=2*(x+.5)/w-1,v=1-2*(y+.5)/h
    // 원근 투영의 w 값과 화면 좌표로 같은 표면점의 월드 좌표를 복원한다.
    const z=(1-inv[3]*u/d-inv[7]*v/d-inv[15]/d)/inv[11]
    const X=(inv[0]*u+inv[4]*v+inv[12])/d+inv[8]*z
    const Y=(inv[1]*u+inv[5]*v+inv[13])/d+inv[9]*z
    const Z=(inv[2]*u+inv[6]*v+inv[14])/d+inv[10]*z
    const gx=nx*w*.5*d,gy=-ny*h*.5*d,gz=-gx*u-gy*v
    const dx=gx*m[0]+gy*m[1]+gz*m[3]
    const dy=gx*m[4]+gy*m[5]+gz*m[7]
    const dz=gx*m[8]+gy*m[9]+gz*m[11]
    const active=terms[owner[k]-1]
    for(const {i,delta:a} of active){
      row[i]=dx*(a[0]*X+a[4]*Y+a[8]*Z+a[12])+
        dy*(a[1]*X+a[5]*Y+a[9]*Z+a[13])+dz*(a[2]*X+a[6]*Y+a[10]*Z+a[14])
    }
    for(const {i} of active){
      const g=weight*row[i]
      system[i][n]+=g*residual
      for(const {i:j} of active)system[i][j]+=g*row[j]
    }
    if(!pose)continue
    const motion=[dx,dy,dz,dz*Y-dy*Z,dx*Z-dz*X,dy*X-dx*Y]
    for(let q=0;q<poseTerms;q++){
      const g=weight*motion[q]
      for(const {i} of active)pose[q][i]+=g*row[i]
      for(let t=0;t<poseTerms;t++)pose[q][n+t]+=g*motion[t]
      pose[q][n+poseTerms]+=g*residual
    }
  }
}

// 카메라 보정량을 소거해 치수의 연립방정식에 반영한다(슈어 보수). 소거한 행은 보정량을 되찾을 때 쓴다.
function eliminate(pose,moved,system){
  const last=n+poseTerms
  for(let q=0;q<poseTerms;q++){
    pose[q][n+q]=pose[q][n+q]*1.035+posePrior
    pose[q][last]-=posePrior*moved[q]
  }
  const coupling=pose.map(row=>row.slice(0,n))
  for(let i=0;i<poseTerms;i++){
    const pivot=pose[i][n+i]
    for(let k=0;k<=last;k++)pose[i][k]/=pivot
    for(let j=0;j<poseTerms;j++){
      if(j===i)continue
      const factor=pose[j][n+i]
      for(let k=0;k<=last;k++)pose[j][k]-=factor*pose[i][k]
    }
  }
  for(let i=0;i<n;i++)for(let q=0;q<poseTerms;q++){
    const c=coupling[q][i]
    for(let j=0;j<n;j++)system[i][j]-=c*pose[q][j]
    system[i][n]-=c*pose[q][last]
  }
}

function moveCamera(view,pose,moved,update){
  const step=pose.map(row=>{
    let x=row[n+poseTerms]
    for(let j=0;j<n;j++)x-=row[j]*update[j]
    return .85*x
  })
  step.forEach((x,q)=>{moved[q]+=x})
  const [x,y,z,a,b,c]=step
  const shift=new Matrix4().makeRotationFromEuler(new Euler(a,b,c)).setPosition(x,y,z)
  view.matrix=new Matrix4().fromArray(view.matrix).multiply(shift).elements
}

function solve(rows,r){
  for(const [i,key] of variables.entries()){
    const prior=i<7?800:200
    rows[i][i]=rows[i][i]*1.035+prior
    rows[i][n]+=prior*(initial[key]-r[key])
  }
  for(let i=0;i<n;i++){
    for(let j=i+1;j<n;j++){
      const factor=rows[j][i]/rows[i][i]
      for(let k=i+1;k<=n;k++)rows[j][k]-=factor*rows[i][k]
    }
  }
  const step=new Float64Array(n)
  for(let i=n-1;i>=0;i--){
    let x=rows[i][n]
    for(let j=i+1;j<n;j++)x-=rows[i][j]*step[j]
    step[i]=x/rows[i][i]
  }
  return step
}

// 보정한 카메라는 사본에만 쓴다. 사진을 한 장씩 빼는 검사도 같은 처음 카메라에서 시작한다.
function optimise(model,source){
  const rounds=18
  const views=source.map(v=>({...v})),moved=new Float64Array(poseTerms)
  const top=views.find(v=>v.overhead)
  const {bind,list}=model,r={...initial}
  for(let pass=0;pass<rounds;pass++){
    const base=transforms(bind,r)
    const variants=variables.map(key=>transforms(bind,{...r,[key]:r[key]+epsilon}))
    const terms=derivatives(list,base,variants)
    const rows=variables.map(()=>new Float64Array(n+1))
    const pose=Array.from({length:poseTerms},()=>new Float64Array(n+poseTerms+1))
    for(const v of views)
      sample(v,renderView(list,base,v),terms,rows,2+10*(1-pass/rounds)**3,v===top?pose:null)
    if(top)eliminate(pose,moved,rows)
    const update=solve(rows,r)
    if(top)moveCamera(top,pose,moved,update)
    let movement=0
    for(const [i,key] of variables.entries()){
      const [,lo,hi]=dimensions[key]??(key==='scale'?['',.6,1.5]:['',-.35,.35])
      const next=Math.max(lo,Math.min(hi,r[key]+.85*update[i]))
      movement=Math.max(movement,Math.abs(next-r[key]))
      r[key]=next
    }
    if(movement<.0004)break
  }
  return {ratios:r,views}
}

const regions={
  shoulder:['guard','arm'],hip:['root','thigh'],chest:['chest'],depth:['chest'],
  head:['head'],hand:['hand'],foot:['foot']
}
function score({list,bind},views,r,seen,perView){
  const base=transforms(bind,r)
  let shared=0,union=0
  for(const view of views){
    const previousShared=shared,previousUnion=union
    const {owner}=renderView(list,base,view)
    const {mask,width:w,field}=view
    const visible=new Map()
    for(let k=0;k<mask.length;k++){
      if(mask[k]||owner[k])union++
      if(mask[k]&&owner[k])shared++
      if(!seen||!owner[k]||Math.abs(field[k])>2.5)continue
      if(owner[k-1]&&owner[k+1]&&owner[k-w]&&owner[k+w])continue
      const id=list[owner[k]-1].id
      visible.set(id,(visible.get(id)??0)+1)
    }
    perView?.push((shared-previousShared)/(union-previousUnion))
    if(seen)for(const [id,count] of visible)if(count>=4)seen[id]=(seen[id]??0)+1
  }
  return shared/union
}

// 촬영 방향을 비교할 때는 치수별 재검증이나 채택 없이 첫 추정만 사용한다.
export function estimateRatios(images){
  if(images.length<8||images.length>9)throw Error('정렬된 사진이 부족합니다.')
  for(const [i,{width,height,mask,matrix}] of images.entries()){
    if(!(mask instanceof Uint8Array)||mask.length!==width*height||!mask.includes(1)||!mask.includes(0)||
      matrix?.length!==16||!matrix.every(Number.isFinite)||!new Matrix4().fromArray(matrix).determinant())
      throw Error((i+1)+'번 사진의 배경 분리와 정렬을 확인하세요.')
  }
  const {rig,parts}=createBaseRobotRig()
  const model={bind:rig.pins,list:surfaces(parts)}
  const source=images.map(prepare)
  const {ratios:fit,views}=optimise(model,source)
  const seen={},perView=[]
  const iou=score(model,views,fit,seen,perView)
  // 한 장씩 제외한 재측정은 색에 사용하지 않는다. 원본 화소와 보정된 카메라를 다시 짝짓는다.
  function projection(values){
    return {
      rig,parts,matrices:transforms(rig.pins,{...fit,...values}),
      images:images.map((image,i)=>({...image,matrix:views[i].matrix}))
    }
  }
  return {iou,perView,projection,finish:progress=>verify(model,source,views,fit,seen,iou,progress)}
}

export function fitRatios(images,progress){
  return estimateRatios(images).finish(progress)
}

function verify(model,source,views,fit,seen,iou,progress){
  const omitted=source.map((v,i)=>{
    progress?.((i+1)/(source.length+1))
    return optimise(model,source.filter(other=>other!==v)).ratios
  })
  const values={},reasons={}
  for(const key of keys){
    const names=regions[key]??[key.replace('Width','')]
    const visible=names.some(id=>[id,id+'R',id+'L'].some(k=>seen[k]>=3))
    const [,lo,hi]=dimensions[key]
    if(!visible)reasons[key]='윤곽 부족'
    else if(!Number.isFinite(fit[key])||fit[key]<=lo||fit[key]>=hi)reasons[key]='범위 끝'
    else if(omitted.some(r=>Math.abs(r[key]/fit[key]-1)>.1))reasons[key]='사진별 편차'
    else if(!(iou>score(model,views,{...fit,[key]:1})))reasons[key]='윤곽 개선 없음'
    values[key]=reasons[key]?1:fit[key]
  }
  // 다른 치수를 기본값으로 돌린 뒤에도 실제로 이득이 남는지 확인한다.
  let changed
  do{
    changed=false
    const actual={...fit,...values}
    const current=score(model,views,actual)
    for(const key of keys){
      if(reasons[key]||current>score(model,views,{...actual,[key]:1}))continue
      reasons[key]='윤곽 개선 없음'
      values[key]=1
      changed=true
    }
  }while(changed)
  progress?.(1)
  const final=score(model,views,{...fit,...values})
  if(!(final>=.68))return {
    ...fallback('기체 전체 윤곽이 사진과 잘 맞지 않습니다. 배경과 촬영 방향을 확인하세요.'),iou:final
  }
  return {values,reasons,iou:final}
}
