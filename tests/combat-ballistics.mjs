import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createConfig} from '../dist/v2/combat/config.js'
import {projectile,fly,separation} from '../dist/v2/combat/ballistics.js'
import {CombatCore} from '../dist/v2/combat/core.js'
const read=name=>fs.readFileSync(new URL('../data/ironframe_'+name+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext'))
test('live chaff cuts every missile already in flight, without invulnerability',()=>{
  for(const side of [true,false]){
    const c=duel('micro_missile_pod',85)
    c.tick(fire)
    run(c,21)
    c.tick({}, {x:side?1:0,pressed:['step']})
    run(c,15)
    assert.equal(c.shots.length,4)
    assert.ok(c.shots.every(b=>!b.guided))
    run(c,120)
    assert.equal(c.enemy.hp,side?650:538)
  }
})
test('projectiles keep their launch config and future attacks use new values',()=>{
  const c=duel()
  c.tick(fire)
  run(c,5)
  const e=JSON.parse(read('runtime_ext'))
  e.weapons.find(w=>w.id==='standard_rifle').damage=1
  c.useConfig(createConfig(read('combat_balance'),JSON.stringify(e)))
  run(c,35)
  assert.equal(c.enemy.hp,575)
  c.tick(fire)
  run(c,40)
  assert.equal(c.enemy.hp,574)
})
test('buffered fire after landing obeys seven tick boundary',()=>{
  for(const n of [7,8]){
    const c=duel()
    c.thermal.enter('LandingVent',n)
    c.tick(fire)
    run(c,50)
    assert.equal(c.enemy.hp,n===7?575:650)
  }
})
test('redline increases damage and stagger, which decays after the delay',()=>{
  const c=duel()
  c.thermal.heat=81
  c.tick(fire)
  run(c,40)
  assert.equal(c.enemy.hp,567.5)
  assert.equal(c.enemy.stagger,40.25)
  run(c,100)
  assert.ok(c.enemy.stagger<40.25&&c.enemy.stagger>0)
})
const rifle='standard_rifle',missile='micro_missile_pod'
const point=(x,z=0)=>({x,y:0,z})
function miss(id,d,speed,step=false){
  const w=config.weapons[id],b=projectile(w,point(0),point(d),point(0))
  let closest=Infinity,p=point(d)
  for(let i=1;b.left>0&&i<300;i++){
    const next=point(d,step?7*(1-(1-Math.min(1,i/15))**2):speed*i/60)
    closest=Math.min(closest,fly(b,p,next,step&&i<=11))
    if(step)assert.equal(b.guided,false)
    p=next
  }
  return closest
}
test('Test 7: rifle tracks walking but misses dash, missile loses guidance permanently',()=>{
  assert.ok(miss(rifle,60,12)<1.35)
  assert.ok(miss(rifle,60,28)>5)
  assert.ok(miss(missile,85,12)<1.35)
  for(const [id,d] of [[rifle,60],[missile,85]])assert.ok(miss(id,d,0,true)>=6.9)
  assert.equal(separation(point(-2),point(2),point(0,-1),point(0,1)),0)
})
function duel(weapon=rifle,distance=60){
  return new CombatCore(config,{weapon,distance})
}
const fire={pressed:['fire']}
function run(c,n,a={},b={}){for(let i=0;i<n;i++)c.tick(a,b)}
for(const [id,d] of [['railgun',150],[rifle,90]])test('Test 7 reaction at '+d+' m against retreating shutdown',()=>{
  const c=duel(id,d)
  c.enemy.thermal.addHeat(100,'action')
  const flee={z:-1}
  run(c,11,{},flee)
  c.tick(fire,flee)
  run(c,54,{},flee)
  assert.ok(c.enemy.hp<650)
  assert.ok(c.enemy.mover.z < -d/2-8)
})
test('guard blocks a whole shotgun volley and charges heat per pellet',()=>{
  const c=duel('auto_shotgun',10)
  run(c,6,{},{guard:true})
  c.tick(fire,{guard:true})
  run(c,15,{},{guard:true})
  assert.equal(c.enemy.hp,650)
  assert.equal(c.enemy.stagger,0)
  assert.ok(Math.abs(c.enemy.thermal.heat-10-17/6)<1e-8)
})
test('railgun staggers for 42 ticks, shutdown runs in parallel',()=>{
  const c=duel('railgun',100)
  c.enemy.thermal.addHeat(100,'action')
  c.tick(fire)
  while(c.time<66&&c.enemy.hp===650)c.tick()
  assert.equal(c.enemy.hp,515)
  assert.equal(c.enemy.stun,42)
  const z=c.enemy.mover.z
  run(c,42,{},{z:1})
  assert.equal(c.enemy.mover.z,z)
  assert.equal(c.enemy.stun,0)
  assert.equal(c.enemy.thermal.isOverheated,false)
})
test('melee reaches 35m once and cannot chase outside sync',()=>{
  for(const d of [35,36]){
    const c=duel(rifle,d)
    c.tick({pressed:['melee']})
    run(c,90)
    assert.equal(c.enemy.hp,d===35?570:650)
  }
})
test('four missiles consume one round and rifle magazine automatically reloads',()=>{
  const c=duel(missile,85)
  c.tick(fire);run(c,21)
  assert.equal(c.shots.length,4)
  assert.equal(c.snapshot().unit.ammo,2)
  run(c,90)
  assert.equal(c.enemy.hp,538)
  const r=duel(rifle,200)
  for(let i=0;i<8;i++){r.tick(fire);run(r,26)}
  assert.equal(r.snapshot().unit.ammo,0)
  run(r,168)
  assert.equal(r.snapshot().unit.ammo,8)
})
test('simultaneous lethal hits are both applied',()=>{
  const c=duel()
  c.enemy.hp=c.player.hp=75
  c.tick(fire,fire);run(c,40)
  assert.equal(c.enemy.hp,0)
  assert.equal(c.player.hp,0)
})
