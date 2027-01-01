import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../dist/t.js'
import {bodyFixture} from './equipment/bodies.js'
import {fit} from '../dist/v2/artic/fit.js'
import {cutParts} from '../dist/v2/artic/cut.js'

// 등 뒤의 막대가 몸과 두 팔을 가로지르고, 막대 끝의 공이 팔뚝 뒤에 붙은 기체.
function carrier(size=1){
  const body=bodyFixture(0),{pins,height:h}=body,extra=[]
  const add=(g,x,y,z)=>{
    g=g.toNonIndexed();g.translate(x,y,z);extra.push(...g.attributes.position.array)
  }
  const y=(pins.foreR[1]*.45+pins.handR[1]*.55),z=Math.min(pins.foreR[2],pins.foreL[2])
  const reach=Math.abs(pins.foreR[0]),r=.055*h*size
  const before=fit(body.packed),depth=.075*h
  add(new T.BoxGeometry(2*reach,.03*h,.03*h),0,y,z-.02*h)
  for(const s of [-1,1])add(new T.SphereGeometry(r,14,10),s*reach,y,z-depth-.4*r)
  const old=body.ids.length,count=old+extra.length/9,packed=new Float32Array(count*24)
  packed.set(body.packed.subarray(0,old*9));packed.set(extra,old*9)
  return {body,before,packed,old,count,h,box:12}
}

for(const size of [1,1.25])test(`등짐의 막대와 공이 팔을 가려도 손끝까지 팔로 잇는다 (${size}배)`,()=>{
  const {before,packed,old,count,h,box}=carrier(size),{rig,labels}=fit(packed)
  for(const id of ['foreR','handR','foreL','handL'])
    assert.ok(Math.abs(rig.pins[id][1]-before.rig.pins[id][1])<.03*h,`${id} ${rig.pins[id][1]} ${before.rig.pins[id][1]}`)
  for(const s of ['R','L'])assert.ok(Math.abs(rig.cuts[s].end-before.rig.cuts[s].end)<.03*h)
  // 공의 뒤쪽 절반은 팔을 따라 움직이지 않는다.
  let ball=0,moved=0
  const zs=[];for(let f=old+box;f<count;f++)zs.push(packed[9*f+2])
  const middle=(Math.min(...zs)+Math.max(...zs))/2
  for(let f=old+box;f<count;f++)if(packed[9*f+2]<middle){ball++;if(/^(arm|fore|hand)/.test(rig.keys[labels[f]]))moved++}
  assert.ok(moved<.05*ball,`${moved}/${ball}`)
  const cut=cutParts(packed,labels,rig)
  assert.ok(cut)
})

test('팔을 가린 것이 없으면 깊이로 자르지 않는다',()=>{
  for(let i=0;i<7;i++){
    const {armRear}=fit(bodyFixture(i).packed).rig.anatomy??{}
    assert.deepEqual([armRear?.R??null,armRear?.L??null],[null,null],String(i))
  }
})
