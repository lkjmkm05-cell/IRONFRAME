import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Mesh,BoxGeometry,MeshStandardMaterial} from '../dist/t.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {transforms} from '../dist/v2/fit/fit.js'
import {sceneFor,headShape,packShape,wingShape,findShapes} from '../dist/v2/fit/part-shapes.js'
import {withShapes} from '../dist/v2/fit/photos.js'
import {installShapes,shapeStatus} from '../dist/v2/fit/shape-parts.js'
import {shapedRobot} from '../dist/v2/fit/shape.js'
import {paintRobot} from '../dist/v2/fit/paint.js'
import {disposeBody} from '../dist/v2/play/view.js'
import {silhouette} from '../dist/v2/auto9/check.js'
import {baseUnit} from '../dist/v2/play/unit.js'
import {findWeapon} from './fit/weapon-study.js'
import {exact,measure,geometry,cameras,attachment} from './fit/part-fixture.js'

export function reference(index){
  const {robot,views}=exact(index,false)
  const {rig}=createBaseRobotRig(),values=robot.truth
  const matrices=transforms(rig.pins,{...values,scale:1,pitch:0,yaw:0,roll:0,x:0,y:0,z:0})
  return {robot,values,scene:sceneFor({rig,matrices,images:views},values)}
}

test('기본 머리를 유지하고 뿔이 있는 머리만 관절에 연결한다',()=>{
  assert.equal(headShape(reference(0).scene).positions,undefined)
  const {scene,robot,values}=reference(1)
  const head=headShape(scene)
  assert.ok(head.positions,head.reason)
  assert.ok(head.indices.length<=7800)
  assert.ok(attachment(scene.parts,'head',head))
  const shapes={head:{...head,state:'사진 모양'}}
  const held=measure(robot,1,values,shapes,'head')
  assert.ok(held.iou>.80&&held.iou>held.base,JSON.stringify(held))
  const model=shapedRobot(values)
  shapes.head.colors={'shape-head:0':{hex:0x913829}}
  const shape=installShapes(model.parts,shapes)
  const paint=paintRobot(model.parts,shape.colors)
  const added=model.parts.head.children.find(m=>m.userData.plate==='shape-head:0')
  const neck=model.parts.head.children.find(m=>m.name==='neck')
  const actor=baseUnit(model)
  const origin=new Vector3()
  actor.apply('idle',0)
  added.getWorldPosition(origin)
  actor.apply('idle',.25)
  assert.ok(origin.distanceTo(added.getWorldPosition(new Vector3()))>0)
  assert.equal(added.parent,neck.parent)
  assert.ok(neck.visible)
  shape.select(false);paint.select(true,1);shape.select(true)
  assert.ok(added.visible)
  assert.notEqual(added.material.color.getHex(),0x913829)
  paint.select(false)
  assert.equal(added.material.color.getHex(),0xc8d6d8)
})

test('한쪽에 달린 안테나를 반대로 복제하지 않는다',()=>{
  const {scene}=reference(2)
  const head=headShape(scene)
  assert.ok(head.positions,head.reason)
  const tips=[]
  for(let i=0;i<head.positions.length;i+=3)if(head.positions[i+1]>.38)tips.push(head.positions[i])
  assert.ok(tips.length>5)
  assert.ok(tips.every(x=>x>0))
})

test('모양 계산 실패나 기존 검사 실패에서도 비율과 판 색을 보존한다',()=>{
  const result={values:{head:1.1},colors:{'head:0':{hex:0x213456}}}
  const estimate={projection:()=>({images:[{rgba:[]} ]})}
  assert.equal(withShapes(result,estimate,null,()=>{throw Error()}),result)
  const failed={...result,cause:'촬영 방향 검사 실패'}
  assert.equal(withShapes(failed,estimate,null,()=>({})),failed)
  assert.equal(withShapes(result,estimate,null,()=>({head:{state:'기본'}})).colors,result.colors)
})

test('실제로 선택한 부품 상태와 한국어 조사를 표시한다',()=>{
  const shapes={head:{state:'사진 모양'},pack:{state:'사진 모양'},wing:{state:'없음'}}
  assert.equal(shapeStatus(shapes),'머리와 백팩을 사진 모양으로 바꿨습니다. 사진에 없는 날개를 숨겼습니다.')
  assert.equal(shapeStatus({pack:{state:'없음'},wing:{state:'없음'}}),'사진에 없는 백팩과 날개를 숨겼습니다.')
  assert.equal(shapeStatus(shapes,false),'')
  assert.equal(shapeStatus({pack:{state:'기본'},wing:{state:'기본'}}),'')
  assert.equal(shapeStatus(undefined),'')
})

test('제품에서는 머리와 백팩을 새로 만들지 않고 없는 부품만 숨긴다',()=>{
  const find=index=>{
    const {robot,views}=exact(index,false)
    const {rig}=createBaseRobotRig(),values=robot.truth
    const matrices=transforms(rig.pins,{...values,scale:1,pitch:0,yaw:0,roll:0,x:0,y:0,z:0})
    return findShapes({rig,matrices,images:views},values)
  }
  // 1번은 뿔 머리와 다른 백팩, 4번은 백팩과 날개가 없는 기체다.
  const changed=find(1)
  assert.deepEqual(Object.keys(changed),['pack','wing'])
  assert.equal(changed.pack.state,'기본')
  assert.equal(changed.pack.positions,undefined)
  const empty=find(4)
  assert.equal(empty.pack.state,'없음')
  assert.equal(empty.wing.state,'없음')
})

test('기본 백팩과 날개를 유지하고 비어 있는 등과 날개 자리를 확인한다',()=>{
  const base=reference(0).scene
  const {values,scene}=reference(4)
  assert.equal(wingShape(base).state,'기본')
  assert.equal(wingShape(scene).state,'없음')
  const withoutWings={...scene,rows:scene.rows.filter(row=>!row.id.startsWith('wing'))}
  assert.equal(packShape(withoutWings).state,'없음')
  const {rig}=createBaseRobotRig()
  const sparse={...scene,rig,images:scene.images.slice(0,2)}
  assert.equal(wingShape(sparse).state,'기본')
  const model=shapedRobot(values)
  const toggled=installShapes(model.parts,{pack:{state:'없음'},wing:{state:'없음'}})
  assert.ok(model.parts.pack.children.every(mesh=>!mesh.visible))
  const hidden=['pack','wingL','wingR'].reduce((sum,id)=>sum+model.parts[id].children.length,0)
  const all=Object.values(model.parts).reduce((sum,part)=>sum+part.children.length,0)
  assert.equal(paintRobot(model.parts,{}).total,all-hidden)
  toggled.select(false)
  assert.ok(model.parts.pack.children.every(mesh=>mesh.visible))
})

test('백팩 판정을 독립적으로 적용하고 새로 붙인 메시도 기체 교체 때 정리한다',()=>{
  const {scene,values}=reference(1)
  const pack=packShape(scene)
  assert.ok(pack.positions,pack.reason)
  assert.ok(attachment(scene.parts,'pack',pack))
  const model=shapedRobot(values)
  installShapes(model.parts,{head:{state:'기본'},pack:{...pack,state:'사진 모양'}})
  assert.ok(model.parts.head.children.every(mesh=>mesh.visible))
  const actor=baseUnit(model)
  let geometry=0,material=0
  for(const mesh of model.parts.pack.children.filter(m=>m.userData.plate.startsWith('shape-'))){
    mesh.geometry.addEventListener('dispose',()=>geometry++)
    mesh.material.addEventListener('dispose',()=>material++)
  }
  disposeBody(actor.body)
  assert.ok(geometry>0)
  assert.equal(geometry,material)
})

test('무기가 없는 기체에는 무기를 만들지 않고 실험용 판정은 전투와 분리한다',()=>{
  const {robot,views}=exact(0,false,'weapons')
  const {rig}=createBaseRobotRig(),values=robot.truth
  const matrices=transforms(rig.pins,{...values,scale:1,pitch:0,yaw:0,roll:0,x:0,y:0,z:0})
  const result=findWeapon({rig,matrices,images:views},values)
  assert.equal(result.state,'없음')
  assert.equal(result.positions,undefined)
})

test('목과 떨어진 윤곽 덩어리는 머리에 붙이지 않는다',()=>{
  const {robot,values}=reference(1)
  const speck=new Mesh(new BoxGeometry(.036,.036,.036),new MeshStandardMaterial())
  speck.position.set(.30,.48,0)
  robot.parts.head.add(speck)
  const figure=geometry(robot.parts)
  const images=cameras(1).map(view=>({...view,mask:silhouette(figure,view)}))
  const {rig}=createBaseRobotRig()
  const matrices=transforms(rig.pins,{...values,scale:1,pitch:0,yaw:0,roll:0,x:0,y:0,z:0})
  const shape=headShape(sceneFor({rig,matrices,images},values))
  assert.ok(shape.positions,shape.reason)
  const farthest=Math.max(...shape.positions.filter((_,i)=>i%3===0))
  assert.ok(farthest<.27,'목에 이어지지 않은 조각을 복원함')
})
