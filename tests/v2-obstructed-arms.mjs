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

// 어깨 위로 넓게 펼쳐지고 팔 뒤 바깥으로 정강이 높이까지 늘어진 날개 한 장을 양쪽에 단 기체.
// 복원한 겉면은 이어져 있으므로 팔도 떨어진 도형들 대신 어깨부터 손끝까지 한 덩어리로 만든다.
function winged(wide=.2,lean=.12){
  const body=bodyFixture(0),{pins,height:h}=body,first=fit(body.packed),kept=[],arms=[],wings=[]
  for(let f=0;f<body.ids.length;f++)
    if(!/^(arm|fore|hand)/.test(first.rig.keys[first.labels[f]]))kept.push(...body.packed.subarray(9*f,9*f+9))
  for(const [s,sign] of [['R',-1],['L',1]]){
    const from=first.rig.pins['arm'+s],to=first.rig.pins['hand'+s],low=first.rig.cuts[s].end+.02*h,long=from[1]-low
    const a=new T.BoxGeometry(.08*h,long,.09*h,4,40,4).toNonIndexed(),p=a.attributes.position
    for(let i=0;i<p.count;i++){
      const y=p.getY(i)+(from[1]+low)/2,t=(from[1]-y)/(from[1]-to[1])
      p.setXYZ(i,p.getX(i)+from[0]+(to[0]-from[0])*t,y,p.getZ(i)+to[2])
    }
    arms.push(...p.array)
    const top=from[1]+.2*h,end=first.rig.pins['shin'+s][1]-.05*h,w=wide*h
    const g=new T.BoxGeometry(w,top-end,.02*h,20,60,1).toNonIndexed()
    g.translate(pins['fore'+s][0]+sign*(.02*h+w/2),(top+end)/2,to[2]-.12*h)
    // 팔 가까이에서 내려오다가 끝으로 갈수록 등 뒤로 빠진다.
    const q=g.attributes.position
    for(let i=0;i<q.count;i++)q.setZ(i,q.getZ(i)-lean*h*(Math.max(0,from[1]-q.getY(i))/(from[1]-end))**3)
    wings.push([s,q.array])
  }
  const plain=[...kept,...arms],make=list=>{const p=new Float32Array(list.length/9*24);p.set(list);return p}
  let all=plain.slice(),sides=[]
  for(const [s,g] of wings){const from=all.length/9;for(const v of g)all.push(v);sides.push([s,from,all.length/9])}
  return {before:fit(make(plain)),packed:make(all),sides,h,arms:[kept.length/9,plain.length/9]}
}

for(const [wide,lean] of [[.2,.15],[.34,.3]])test(`팔 뒤에 늘어진 날개는 팔다리로 쪼개지지 않고 한 장으로 가슴을 따른다 (${wide})`,()=>{
  const {before,packed,sides,h,arms}=winged(wide,lean),{rig,labels}=fit(packed)
  for(const [s,from,to] of sides){
    const count={}
    for(let f=from;f<to;f++){const k=rig.keys[labels[f]];count[k]=(count[k]??0)+1}
    assert.ok((count['wing'+s]??0)>.97*(to-from),JSON.stringify(count))
  }
  // 팔은 날개를 따라가지 않고 그대로 남는다.
  let same=0,total=0
  for(let f=arms[0];f<arms[1];f++)if(/^(arm|fore|hand)/.test(before.rig.keys[before.labels[f]])){
    total++;if(/^(arm|fore|hand)/.test(rig.keys[labels[f]]))same++
  }
  assert.ok(total>500&&same>.95*total,same+'/'+total)
  for(const id of ['handR','handL'])
    assert.ok(Math.hypot(...rig.pins[id].map((v,i)=>v-before.rig.pins[id][i]))<.05*h,id+' '+rig.pins[id]+' / '+before.rig.pins[id])
  for(const s of ['R','L'])assert.ok(Math.abs(rig.cuts[s].end-before.rig.cuts[s].end)<.03*h)
  assert.ok(cutParts(packed,labels,rig))
})
