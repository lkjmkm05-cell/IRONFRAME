import {Matrix4,Vector3,Box3} from '../../t.js'
import {createBaseRobotRig} from '../base-robot-rig.js'
import {sides} from '../rig-trial/motion.js'
import {safeStride} from '../artic/stride.js'

export const dimensions={
  arm:['위팔 길이',0.93,1.28],fore:['아래팔 길이',0.75,1.35],
  thigh:['허벅지 길이',0.89,1.13],shin:['정강이 길이',0.87,1.14],
  shoulder:['어깨 폭',0.975,1.18],hip:['골반 폭',0.86,1.2],
  chest:['몸통 폭',0.85,1.075],depth:['몸통 두께',0.82,1.24],
  head:['머리 크기',0.8,1.2],hand:['손 크기',0.7,1.35],foot:['발 크기',0.75,1.13],
  armWidth:['위팔 굵기',0.85,1.075],foreWidth:['아래팔 굵기',0.8,1.16],
  thighWidth:['허벅지 굵기',0.8,1.18],shinWidth:['정강이 굵기',0.82,1.15]
}
export const keys=Object.keys(dimensions)
export const defaults=Object.fromEntries(keys.map(key=>[key,1]))

// 정수리와 발바닥을 고정하고 남는 높이를 몸통에 배분한다.
// 각 행렬은 관절 기준 좌표를 변형 후의 기체 좌표로 보낸다.
export function layout(bind,r){
  const transforms={}
  function place(id,x,y,z,sx,sy=sx,sz=sx){
    return transforms[id]=new Matrix4().makeScale(sx,sy,sz).setPosition(x,y,z)
  }
  const neck=1-(1-bind.head[1])*r.head
  const hip=-1+(1+bind.footL[1])*r.foot+
    (bind.shinL[1]-bind.footL[1])*r.shin+(bind.thighL[1]-bind.shinL[1])*r.thigh
  const trunk=(neck-hip)/(bind.head[1]-bind.thighL[1])
  const level=y=>hip+(y-bind.thighL[1])*trunk
  place('head',0,neck,0,r.head)
  place('root',0,level(bind.root[1]),0,r.hip,trunk,1)
  place('chest',0,level(bind.chest[1]),bind.chest[2],r.chest,trunk,r.depth)
  const back=bind.pack[2]+.15*(1-r.depth)
  place('pack',0,level(bind.pack[1]),back,1,trunk,1)
  for(const s of sides){
    const pin=id=>bind[id+s]
    const g=pin('wing'),a=pin('arm'),h=pin('thigh')
    const y=level(g[1])
    place('wing'+s,g[0],y,back+g[2]-bind.pack[2],1,Math.min(trunk,(1-y)/.52),1)
    place('guard'+s,a[0]*r.shoulder,level(a[1]),a[2],r.armWidth,Math.min(r.armWidth,trunk),r.armWidth)
    place('skirt'+s,h[0]*r.hip,level(pin('skirt')[1]),pin('skirt')[2],1)
    for(const [upper,lower,end,width] of [['arm','fore','hand',r.shoulder],['thigh','shin','foot',r.hip]]){
      const start=pin(upper)
      const p=new Vector3(start[0]*width,level(start[1]),start[2])
      for(const [part,next] of [[upper,lower],[lower,end]]){
        const axis=new Vector3(...pin(next)).sub(new Vector3(...pin(part)))
        const length=r[part],thickness=r[part+'Width']
        const m=place(part+s,p.x,p.y,p.z,thickness,length,thickness)
        // 비스듬한 뼈의 양 끝은 길이만 따라가고 수평 단면은 굵기만 따라간다.
        m.elements[4]=(length-thickness)*axis.x/axis.y
        m.elements[6]=(length-thickness)*axis.z/axis.y
        p.addScaledVector(axis,length)
      }
      place(end+s,p.x,p.y,p.z,r[end])
    }
  }
  return transforms
}

export function shapedRobot(values){
  const model=createBaseRobotRig(),{parts,rig}=model
  const ratios={...defaults}
  for(const key of keys){
    const [,lo,hi]=dimensions[key],value=values[key]
    if(value>=lo&&value<=hi&&Number.isFinite(value))ratios[key]=value
  }
  const transforms=layout(rig.pins,ratios)
  const bounds=new Box3()
  for(const [id,group] of Object.entries(parts)){
    const m=transforms[id]
    group.position.setFromMatrixPosition(m)
    if(rig.pins[id])rig.pins[id]=group.position.toArray()
    const local=m.clone().setPosition(0,0,0)
    for(const mesh of group.children){
      mesh.updateMatrix()
      mesh.geometry.applyMatrix4(mesh.matrix.clone().invert().multiply(local).multiply(mesh.matrix))
    }
    bounds.expandByObject(group,true)
  }
  rig.width=bounds.max.x-bounds.min.x
  rig.stride=safeStride(rig)
  return model
}
