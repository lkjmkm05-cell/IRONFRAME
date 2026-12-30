import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from '../dist/t.js'
import {createBaseRobotRig} from '../dist/v2/base-robot-rig.js'
import {createRobot} from '../dist/v2/robot.js'
import {baseUnit} from '../dist/v2/play/unit.js'
import {pose} from '../dist/v2/play/pose.js'
import {modes,sides} from '../dist/v2/rig-trial/motion.js'

const near=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-8,label)
const coincides=(a,b,label)=>near(a.distanceTo(b),0,label)
const origin=(rig,id)=>new Vector3(...rig.pins[id])

test('bind geometry is preserved, assigned once and on the correct side',()=>{
  const {rig,parts}=createBaseRobotRig()
  const source=createRobot()
  const original=[]
  source.traverse(mesh=>{if(mesh.isMesh&&mesh.parent===source)original.push(mesh)})
  assert.deepEqual(Object.keys(parts),rig.keys)
  let triangles=0
  for(const [id,part] of Object.entries(parts)){
    coincides(part.position,origin(rig,id.startsWith('guard')?'arm'+id.at(-1):id),id)
    if(id.startsWith('skirt'))assert.equal(part.children.length,0,id)
    else assert.ok(part.children.length>0,id)
    part.updateMatrixWorld(true)
    for(const mesh of part.children){
      const index=original.findIndex(candidate=>candidate.name===mesh.name&&
        candidate.matrixWorld.elements.every((n,i)=>Math.abs(n-mesh.matrixWorld.elements[i])<1e-8)&&
        candidate.geometry.attributes.position.array.every((n,i)=>n===mesh.geometry.attributes.position.array[i]))
      assert.notEqual(index,-1,id+' '+mesh.name)
      const [candidate]=original.splice(index,1)
      assert.equal(mesh.material.color.getHex(),candidate.material.color.getHex())
      if(/[RL]$/.test(id)){
        const {x}=new Box3().setFromObject(mesh,true).getCenter(new Vector3())
        assert.equal(x<0?'R':'L',id.at(-1),mesh.name)
      }
      triangles+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3
    }
  }
  assert.deepEqual(original.map(mesh=>mesh.name),[])
  assert.equal(baseUnit({rig,parts}).triangles,triangles)
})

test('64 samples per motion preserve joint lengths and keep support feet planted',()=>{
  const {rig,parts}=createBaseRobotRig()
  const actor=baseUnit({rig,parts})
  for(const mode of Object.keys(modes)){
    const contact={},counts={R:0,L:0}
    for(let i=0;i<64;i++){
      const t=i/64
      const {matrices,feet,advance}=pose(rig,mode,t)
      actor.apply(mode,t)
      actor.body.updateMatrixWorld(true)
      actor.body.traverse(object=>assert.ok(object.matrixWorld.elements.every(Number.isFinite),object.name))
      assert.deepEqual(Object.keys(matrices).sort(),rig.keys.slice().sort())
      for(const m of Object.values(matrices)){
        assert.ok(m.elements.every(Number.isFinite))
        near(m.determinant(),1,mode)
      }
      for(const side of sides){
        const pin=(id,parent=id)=>origin(rig,id).applyMatrix4(matrices[parent])
        for(const chain of [['chest','arm','fore','hand'],['root','thigh','shin','foot']]){
          let [parent]=chain
          for(const name of chain.slice(1)){
            const id=name+side
            coincides(pin(id,parent),pin(id),mode+' '+id)
            if(parent.endsWith(side)){
              near(pin(id).distanceTo(pin(parent)),origin(rig,id).distanceTo(origin(rig,parent)),mode+' '+id)
            }
            parent=id
          }
        }
        const foot=feet[side]
        if(!foot.planted){
          delete contact[side]
          continue
        }
        counts[side]++
        coincides(foot.end,foot.target,mode+' '+side)
        const sole=parts['foot'+side].children.find(mesh=>mesh.name==='sole')
        const floor=new Box3().setFromObject(sole,true).min.y
        near(floor,0,mode+' '+side)
        const world=pin('foot'+side).add(new Vector3(0,0,advance))
        contact[side]??=world
        coincides(world,contact[side],mode+' '+side)
      }
    }
    assert.ok(counts.R>0&&counts.L>0,mode)
  }
})
