import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {Sight,sightOf,sights,shapes,reticle} from '../dist/v2/duel/sight.js'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'

const read=name=>fs.readFileSync(new URL('../data/'+name,import.meta.url),'utf8')
const config=createConfig(read('ironframe_combat_balance.json'),read('ironframe_runtime_ext.json'))
const guns=['standard_rifle','auto_shotgun','railgun','micro_missile_pod']
const foe={hp:1,slot:1,warp:0,down:0,shield:0,rise:0},melee=config.strikes[0]

test('every gun changes its sight exactly at its own ranges',()=>{
  for(const id of guns){
    const w=config.weapons[id],{fcs_sync_min_m:min,fcs_sync_max_m:max,unsync_max_range_m:far}=w,e=.001
    for(const [range,want] of [[0,min?'direct':'sync'],[min-e,'direct'],[min,'sync'],[max,'sync'],[max+e,'direct'],[far,'direct'],[far+e,'far']])
      if(range>=0)assert.equal(sightOf(w,range,foe),want,id+' '+range)
  }
})
test('a protected target shows protection at every distance',()=>{
  for(const id of guns)for(const range of [5,60,140,240])for(const key of ['down','shield','rise'])
    assert.equal(sightOf(config.weapons[id],range,{...foe,[key]:1}),'safe')
})
test('the sight agrees with whether the fired shot is guided',()=>{
  for(const id of guns.filter(id=>config.weapons[id].turn_rate_deg_per_sec))for(const distance of [5,10,30,34,36,60,100,120,150,190]){
    const core=new CombatCore(config,{distance,weapon:id})
    const state=sightOf(config.weapons[id],core.snapshot().range,foe)
    core.tick({pressed:['fire']},{})
    for(let i=0;i<60&&!core.shots.length;i++)core.tick({},{})
    assert.ok(core.shots.length,id)
    assert.equal(core.shots[0].guided,state==='sync',id+' '+distance)
  }
})
test('a new state must last four ticks, and a border cannot make it flicker',()=>{
  const w=config.weapons.standard_rifle,sight=new Sight()
  const at=(range,extra)=>sight.tick({enemy:{...foe,...extra},range},w,melee)
  assert.equal(at(100).state,'sync')
  for(let i=0;i<40;i++)assert.equal(at(i%4?111:109).state,'sync')
  at(100)
  for(let i=0;i<3;i++)assert.equal(at(111).state,'sync')
  assert.equal(at(111).state,'direct')
  for(const range of [170,100,170,100,170])assert.equal(at(range).state,'direct')
  assert.equal(at(100,{slot:3}).state,'sync','a new target is read at once')
  assert.equal(at(100,{slot:3,warp:1,shield:120}).state,'safe','so is a respawn')
})
test('the melee button lights only where a lunge tracks',()=>{
  const w=config.weapons.standard_rifle,sight=new Sight(),at=(range,hp=1)=>{for(let i=0;i<4;i++)sight.tick({enemy:{...foe,hp},range},w,melee);return sight.near}
  assert.equal(melee.fcs_sync_max_m,35)
  assert.equal(at(35),true);assert.equal(at(35.01),false);assert.equal(at(3),true);assert.equal(at(3,0),false)
})
test('the five marks differ in outline alone, without any color',()=>{
  // 가운데에서 본 각도마다 선이 지나는 반지름의 종류와 끊긴 비율을 잰다.
  const read=({arcs,bars})=>{
    let covered=0,rings=0
    for(let i=0;i<720;i++){
      const t=(i+.5)*Math.PI/360,n=arcs.filter(([,,a,b])=>t>=a&&t<b).length
      covered+=n>0;rings=Math.max(rings,n)
    }
    return {covered:covered/720,rings,bars:bars.length,size:Math.max(0,...arcs.map(a=>a[1]),...bars.flat().map(Math.abs))}
  }
  const sync=read(shapes.sync),direct=read(shapes.direct),far=read(shapes.far),safe=read(shapes.safe),veil=read(shapes.veil)
  assert.ok(sync.covered===1&&sync.rings===1&&sync.bars===8)
  assert.ok(direct.covered>.4&&direct.covered<.65&&!direct.bars)
  assert.ok(!far.covered&&far.bars===2&&far.size<direct.size/2)
  assert.ok(safe.covered===1&&safe.rings===2&&!safe.bars)
  assert.equal(new Set(Object.values(sights).map(s=>s.label)).size,5)
  assert.ok(veil.covered>.4&&veil.covered<.6&&veil.rings===1&&veil.bars===1)
})
test('one mark is drawn at a time, above robots and with finite points',()=>{
  const {group,show}=reticle()
  for(const state of Object.keys(sights)){
    show(state)
    const on=group.children.filter(c=>c.visible)
    assert.equal(on.length,1)
    for(const mesh of on[0].children){
      assert.equal(mesh.material.depthTest,false)
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    }
  }
})
