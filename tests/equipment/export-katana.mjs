import * as T from '../../dist/t.js'
import {createBaseRobotRig} from '../../dist/v2/base-robot-rig.js'
import {baseUnit} from '../../dist/v2/play/unit.js'
import {sample} from '../../dist/v2/equipment/models.js'
import {equipment} from '../../dist/v2/equipment/mount.js'
import {equipBlade} from '../../dist/v2/equipment/blade.js'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const robot=createBaseRobotRig(),actor=baseUnit(robot),{rig}=actor
const saber=process.argv[2]==='saber',count=saber?54:36
const sword=await equipment(actor,sample('blade',saber?'saber':'katana'))
sword.attach();equipBlade(actor,sword)
const M=()=>new T.Matrix4(),vec=()=>new T.Vector3()
const frames=[]
const ids=Array.from(actor.mounts.keys())
const parent={chest:'root',head:'chest',pack:'chest'}
for(const s of ['R','L'])for(const [id,p] of Object.entries({arm:'chest',fore:'arm'+s,hand:'fore'+s,thigh:'root',shin:'thigh'+s,foot:'shin'+s,guard:'chest',wing:'chest'}))parent[id+s]=p
const bind=Object.fromEntries(ids.map(k=>[k,M().makeTranslation(...(rig.pins[k]??rig.pins['arm'+k.at(-1)]))]))
const origin=M().makeTranslation(0,-rig.ground,0)
let grip
for(let f=0;f<=count;f++){
  actor.ready={melee:saber?{move:'attack',side:f<27?-1:1,age:(f<27?f:f-27)/60}:{move:'attack',age:f/60}}
  actor.apply('punch',f/count,1/60)
  grip??=sword.mesh.matrix.clone()
  assert.ok(grip.elements.every((v,i)=>Math.abs(sword.mesh.matrix.elements[i]-v)<1e-6))
  frames.push(Object.fromEntries(ids.map(k=>[k,origin.clone().multiply(actor.mounts.get(k).matrix).multiply(bind[k])])))
}
const animation={name:saber?'Saber_01_02':'Katana_01',samplers:[],channels:[],extras:saber?{fps:60,impactFrames:[10.8,37.8],durationFrames:54}:{fps:60,impactFrame:14,durationFrames:36}}
const doc={asset:{version:'2.0',generator:'IRONFRAME'},scene:0,scenes:[{nodes:[0,1]}],nodes:[{name:'Origin',children:[2]},{name:'Surveyor',mesh:0,skin:0}],bufferViews:[],accessors:[],materials:[],meshes:[{primitives:[]}],animations:[animation]}
const blocks=[]
let size=0
const add=(array,type,extrema=false,target)=>{
  const n={VEC3:3,VEC4:4,MAT4:16,SCALAR:1}[type]
  const componentType=array instanceof Float32Array?5126:5123
  const bytes=Buffer.from(array.buffer)
  const view={buffer:0,byteOffset:size,byteLength:bytes.length,target}
  const acc={bufferView:doc.bufferViews.push(view)-1,componentType,count:array.length/n,type}
  if(extrema){
    acc.min=Array(n).fill(Infinity);acc.max=Array(n).fill(-Infinity)
    array.forEach((x,i)=>{const k=i%n;acc.min[k]=Math.min(acc.min[k],x);acc.max[k]=Math.max(acc.max[k],x)})
  }
  const padding=(4-bytes.length%4)%4
  blocks.push(bytes,Buffer.alloc(padding));size+=bytes.length+padding
  return doc.accessors.push(acc)-1
}
const input=add(Float32Array.from(frames,(_,i)=>i/60),'SCALAR',true)
for(const k of ids){
  const children=ids.flatMap((key,i)=>parent[key]===k?[i+2]:[])
  const node={name:k,children:children.length?children:undefined}
  const output={translation:[],rotation:[]}
  for(const frame of frames){
    const transform=parent[k]?frame[parent[k]].clone().invert().multiply(frame[k]):frame[k]
    const q=new T.Quaternion().setFromRotationMatrix(transform).normalize()
    let a=q.toArray()
    if(output.rotation.length&&q.dot(new T.Quaternion().fromArray(output.rotation.at(-1)))<0)a=a.map(v=>-v)
    output.translation.push(vec().setFromMatrixPosition(transform).toArray())
    output.rotation.push(a)
  }
  for(const path in output){
    const values=output[path]
    node[path]=values[0]
    if(values.every(a=>a.every((v,i)=>Math.abs(v-values[0][i])<1e-7)))continue
    const index=add(new Float32Array(values.flat()),path==='rotation'?'VEC4':'VEC3')
    const sampler=animation.samplers.push({input,output:index,interpolation:'LINEAR'})-1
    animation.channels.push({sampler,target:{node:doc.nodes.length,path}})
  }
  doc.nodes.push(node)
}
doc.skins=[{skeleton:0,joints:ids.map((_,i)=>i+2),inverseBindMatrices:add(new Float32Array(ids.flatMap(k=>bind[k].clone().invert().toArray())),'MAT4')}]
const groups=new Map()
function bake(node,matrix,bone){
  if(node.matrixAutoUpdate)node.updateMatrix()
  const world=matrix.clone().multiply(node.matrix)
  for(const ch of node.children)bake(ch,world,bone)
  if(!node.geometry)return
  const mat=node.material
  const pbr={baseColorFactor:[...mat.color.toArray(),mat.opacity],metallicFactor:mat.metalness,roughnessFactor:mat.roughness}
  const material={pbrMetallicRoughness:pbr,alphaMode:mat.transparent?'BLEND':undefined,emissiveFactor:mat.emissive.toArray()}
  const key=JSON.stringify(material)
  if(!groups.has(key))groups.set(key,{material,position:[],normal:[],joint:[],weights:[],index:[]})
  const g=groups.get(key),offset=g.position.length/3,geo=node.geometry.clone().applyMatrix4(world)
  g.position.push(...geo.attributes.position.array)
  g.normal.push(...geo.attributes.normal.array)
  for(let i=0;i<geo.attributes.position.count;i++){g.joint.push(bone,0,0,0);g.weights.push(1,0,0,0)}
  for(let i=0;i<(geo.index?.count??geo.attributes.position.count);i++)g.index.push(offset+(geo.index?.getX(i)??i))
}
ids.forEach((k,i)=>bake(robot.parts[k],M(),i))
bake(sword.mesh,M(),ids.indexOf('handR'))
for(const g of groups.values()){
  const attributes={POSITION:add(new Float32Array(g.position),'VEC3',true,34962),NORMAL:add(new Float32Array(g.normal),'VEC3',false,34962),
    JOINTS_0:add(new Uint16Array(g.joint),'VEC4',false,34962),WEIGHTS_0:add(new Float32Array(g.weights),'VEC4',false,34962)}
  const indices=add(new Uint16Array(g.index),'SCALAR',false,34963)
  doc.meshes[0].primitives.push({attributes,indices,material:doc.materials.push(g.material)-1})
}
doc.buffers=[{byteLength:size}]
const bin=Buffer.concat(blocks)
const raw=Buffer.from(JSON.stringify(doc))
const json=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)])
const u=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const result=Buffer.concat([Buffer.from('glTF'),u(2),u(28+bin.length+json.length),u(json.length),Buffer.from('JSON'),json,u(bin.length),Buffer.from('BIN\0'),bin])
const check=JSON.parse(result.subarray(20,20+result.readUInt32LE(12)))
const data=result.subarray(28+result.readUInt32LE(12))
assert.equal(data.length,check.buffers[0].byteLength)
const clips=check.animations[0]
for(let f=0;f<frames.length;f++){
  for(const channel of clips.channels){
    const {target,sampler}=channel,acc=check.accessors[clips.samplers[sampler].output]
    const start=check.bufferViews[acc.bufferView].byteOffset,len=target.path==='rotation'?4:3
    check.nodes[target.node][target.path]=Array.from({length:len},(_,j)=>data.readFloatLE(start+4*(len*f+j)))
  }
  function validate(i,base){
    const node=check.nodes[i]
    const curr=base.clone().multiply(M().compose(vec().fromArray(node.translation),new T.Quaternion().fromArray(node.rotation),vec().setScalar(1)))
    assert.ok(curr.elements.every((x,k)=>Math.abs(x-frames[f][node.name].elements[k])<1e-5))
    for(const c of node.children??[])validate(c,curr)
  }
  validate(2,M())
}
console.log({bytes:result.length,frames:frames.length,bones:ids.length,channels:clips.channels.length})
mkdirSync(new URL('./captures/',import.meta.url),{recursive:true})
writeFileSync(new URL(saber?'./captures/saber-54f.glb':'./captures/katana-36f.glb',import.meta.url),result)
