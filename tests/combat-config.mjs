import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {ConfigError,createConfig} from '../dist/v2/combat/config.js'
import {ConfigStore} from '../dist/v2/duel/config-store.js'

const read=name=>fs.readFileSync(new URL('../data/'+name,import.meta.url),'utf8')
const balance=read('ironframe_combat_balance.json'),ext=read('ironframe_runtime_ext.json')
// Each case edits a copy. The read-only original is never written.
function edited(change){
  const b=JSON.parse(balance),e=JSON.parse(ext)
  change(b,e)
  return [JSON.stringify(b),JSON.stringify(e)]
}
const rejects=(change,pattern)=>assert.throws(()=>createConfig(...edited(change)),
  e=>e instanceof ConfigError&&e.issues.some(x=>pattern.test(x))||assert.fail(e.message))

test('the site copies match the data files',()=>{
  for(const name of ['ironframe_combat_balance.json','ironframe_runtime_ext.json'])
    assert.ok(fs.readFileSync(new URL('../data/'+name,import.meta.url)).equals(
      fs.readFileSync(new URL('../dist/data/'+name,import.meta.url))),name+': run npm run sync-data')
})

test('seconds become integer 60Hz ticks',()=>{
  const {ticks,frames,weapons}=createConfig(balance,ext)
  assert.deepEqual({...ticks},{dashStartup:3,dashMinActive:9,guardDeploy:5,inputBuffer:7,homingCut:11,chaffStep:15,
    groundCoolDelay:24,stagger:42,staggerDecayDelay:90,overheat:66,respawnInvuln:120,syncLungeMax:56,
    chainMin:6,chainMax:18,hitstun:30,down:48,rise:30})
  assert.deepEqual(Object.fromEntries(Object.entries(frames).map(([id,f])=>[id,[f.landingTicks.normal,f.landingTicks.redline]])),{
    medium_standard:[21,29],light_high_mobility:[18,26],heavy_firepower:[25,33],stripped_emergency:[17,25]})
  assert.deepEqual({...weapons.railgun.ticks},{windup:11,active:1,recovery:21,cooldown:132,reload:300})
  assert.equal(weapons.pile_bunker_blade.ticks.reload,null)
})

test('the compiled config cannot be changed by the game',()=>{
  const config=createConfig(balance,ext)
  assert.throws(()=>{config.balance.base_movement.walk_speed_mps=99},TypeError)
  assert.throws(()=>{config.weapons.railgun.ticks.windup=0},TypeError)
})

test('unknown, missing and out-of-range fields are rejected with their path',()=>{
  rejects(b=>{b.frames[0].max_hp=650},/balance.*frames\[0\]\.max_hp/)
  rejects(b=>{delete b.thermal_system.cooling.ground_passive_cool_delay_sec},/cooling\.ground_passive_cool_delay_sec/)
  rejects(b=>{b.base_movement.walk_speed_mps=0},/walk_speed_mps/)
  rejects(b=>{b.thermal_system.overheat.can_step='no'},/can_step/)
  rejects((b,e)=>{e.weapons[0].damage=-1},/runtime_ext.*weapons\[0\]\.damage/)
  rejects((b,e)=>{e.physics.gravity=1},/physics\.gravity/)
  assert.throws(()=>createConfig('[]',ext),ConfigError)
  assert.throws(()=>createConfig('null',ext),ConfigError)
})

test('values that contradict each other are rejected',()=>{
  rejects(b=>{b.redline_system.extra_landing_recovery_sec=.2},/landing_vent_redline_recovery_sec/)
  rejects(b=>{b.metadata.reference_fps=30},/reference_fps/)
  rejects(b=>{b.metadata.balance_version='0.2.0'},/requires_balance_version/)
  rejects(b=>{b.weapons[1].id=b.weapons[0].id},/weapons.*id/)
  rejects((b,e)=>{e.frames.pop()},/heavy_firepower/)
  rejects((b,e)=>{e.weapons.pop()},/railgun/)
  rejects((b,e)=>{e.weapons[2].guard_heat_per_use=16},/guard_heat_per_use/)
  rejects((b,e)=>{e.weapons[2].reload_sec=null},/reload_sec/)
})

test('overheat must lock every escape',()=>{
  for(const key of ['can_boost','can_step','can_cancel'])
    rejects(b=>{b.thermal_system.overheat[key]=true},new RegExp(key))
})

test('a good save is offered once and a bad save keeps the last good config',async()=>{
  let files={balance,ext}
  const store=new ConfigStore(async()=>({...files}))
  const first=await store.reload()
  assert.equal(first,true)
  assert.equal(store.current.balance.base_movement.boost_dash_speed_mps,28)
  files.balance=edited(b=>{b.base_movement.boost_dash_speed_mps=29})[0]
  assert.equal(await store.reload(),true)
  const good=store.current
  assert.equal(good.balance.base_movement.boost_dash_speed_mps,29)
  for(const broken of [balance.slice(0,900),edited(b=>{b.redline_system.extra_landing_recovery_sec=.2})[0]]){
    files.balance=broken
    assert.equal(await store.reload(),false)
    assert.equal(store.current,good)
    assert.match(store.error,/ironframe_combat_balance\.json/)
  }
  files.balance=balance
  assert.equal(await store.reload(),true)
  assert.equal(store.error,'')
  assert.equal(store.current.balance.base_movement.boost_dash_speed_mps,28)
})

test('a slow older read cannot overwrite a newer save',async()=>{
  const waits=[]
  const store=new ConfigStore(()=>new Promise(done=>waits.push(done)))
  const old=store.reload(),latest=store.reload()
  waits[1]({balance:edited(b=>{b.base_movement.walk_speed_mps=14})[0],ext})
  assert.equal(await latest,true)
  waits[0]({balance,ext})
  assert.equal(await old,false)
  assert.equal(store.current.balance.base_movement.walk_speed_mps,14)
  assert.equal(store.error,'')
})

test('a failed download is reported without dropping the config',async()=>{
  let fail=false
  const store=new ConfigStore(async()=>{if(fail)throw Error('offline');return {balance,ext}})
  await store.reload();const good=store.current;fail=true
  assert.equal(await store.reload(),false)
  assert.equal(store.current,good)
  assert.match(store.error,/offline/)
})
