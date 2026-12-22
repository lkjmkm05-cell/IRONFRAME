import assert from 'node:assert/strict'
import {forge} from '../dist/forge.js'
import {photoMesh} from '../dist/photo-mesh.js'
import {Box3} from '../dist/t.js'
const skin={W:16,H:32,rows:Array.from({length:32},()=>[0,1]),rgba:new Uint8Array(16*32*4).fill(255)}
const shape={skin,box:[0,0,16,32],paths:[[[0,0],[1000,0],[1000,1000],[620,1000],[500,720],[380,1000],[0,1000]]]}
const part={shape,form:'free'}
const simple=photoMesh('shin',1,part,100,220,90)
const shaped=photoMesh('shin',1,{...part,rigid:true},100,220,90)
function shell(mesh){
 const g=mesh.geometry
 return g.attributes.position.array.slice(3*g.userData.shellStart)
}
const a=shell(simple),b=shell(shaped)
assert.equal(a.length,b.length)
assert(b.some((v,i)=>i%3===2&&Math.abs(a[i]-v)>3))
assert(b.every((v,i)=>i%3===2||v===a[i]))
const uv=shaped.geometry.attributes.uv
assert(new Set(Array.from(uv.array.slice(-96)).filter((_,i)=>i%2)).size>3)
const side=photoMesh('shin',1,{...part,rigid:true,views:{2:{skin}}},100,220,90)
assert.deepEqual(shell(side),shell(photoMesh('shin',1,{...part,views:{2:{skin}}},100,220,90)))
function joint(w){
 const cfg={photoOnly:true,fit:{rigid:true},thigh1:{shape,w},shin1:{shape,w}}
 const unit=forge(cfg),knee=unit.root.getObjectByName('knee1')
 assert(!unit.root.getObjectByName('knee-1'))
 const size=new Box3().setFromObject(knee).max.x
 for(const angle of [0,.7,1.6,2.3]){
  const mid=[87,365,120]
  const leg={k:-1,hip:{xyz:[87,600,120]},knee:{xyz:mid},ankle:{xyz:[87,365-235*Math.cos(angle),120-235*Math.sin(angle)]},pitch:0}
  unit.update({arms:[],legs:[leg],state:{bearing:0,t:0,fall:0,debris:0,dash:0,hit:0},center:0,lean:0,mirror:1,torso:360,near:1,slash:0})
  assert.deepEqual(knee.position.toArray(),mid)
  assert(Math.abs(knee.quaternion.length()-1)<1e-6)
  for(const key of ['thigh1','shin1'])assert(new Box3().setFromObject(unit.pieces[key]).intersectsBox(new Box3().setFromObject(knee)))
 }
 unit.dispose()
 return size
}
assert(joint(60)<joint(140))
