import {PerspectiveCamera,Vector3} from '../dist/t.js'
import {bossCamera} from '../dist/v2/duel/boss-view.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'
const read=id=>readFileSync(new URL('../data/ironframe_'+id+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext'))

const fight=(distance=60,opts={})=>new CombatCore(config,{boss:true,distance,...opts})
const ticks=(c,n,input)=>{for(let i=0;i<n;i++)c.tick(input)}
function attack(id,distance=60){
  const c=fight(distance)
  c.boss.begin(id,c.mover)
  return c
}
function strike(c,id='standard_rifle',damage=0,stagger=0){
  c.boss.hits.push({w:config.weapons[id],damage,stagger,owner:0})
}
const damage=c=>c.player.maxHp-c.player.hp

test('camera leaves room for the boss panel, warning and head in both orientations',()=>{
  for(const [w,h] of [[667,375],[844,390],[320,568],[375,812]]){
    const camera=new PerspectiveCamera(50,w/h,.3,450)
    if(w<h)camera.setViewOffset(w,h,0,h*.07*Math.min(1,Math.max(0,(h/w-1.6)*2.5)),w,h)
    for(const d of [4,10,30,60,190]){
      const {unit,enemy}=fight(d).snapshot()
      bossCamera(camera,unit,enemy,0,-1,w<h)
      camera.updateMatrixWorld()
      const head=new Vector3(enemy.x,enemy.height,enemy.z).project(camera)
      const y=(1-head.y)*h/2
      assert.ok(y>(w<h?144:106)&&y<h&&Math.abs(head.x)<.8,[w,h,d,y,head.x].join())
    }
  }
})
test('solo seat, optional awakening, radius, no boss reserve or second pilot',()=>{
  const c=fight(60,{awakening:false})
  assert.equal(c.enemy,c.boss)
  assert.equal(c.player.radius,1)
  assert.equal(c.enemy.radius,3)
  assert.equal(c.enemy.hp,6000)
  assert.equal(c.enemy.snapshot().height,12)
  assert.equal(c.enemy.awaken,undefined)
  assert.equal(c.enemy.thermal,undefined)
  assert.deepEqual(c.snapshot().supply,[100,null])
  assert.throws(()=>fight(60,{teamSize:0}))
  c.tick()
  assert.ok(Math.abs(Math.hypot(c.boss.mover.x,c.boss.mover.z+30)-9/60)<1e-8)
  strike(c,'standard_rifle',6000)
  c.tick()
  assert.equal(c.result,'win')
  assert.equal(c.enemy.hp,0)
})
test('three lives and a simultaneous final hit is a draw',()=>{
  const c=fight()
  c.player.hp=0;c.tick()
  assert.equal(c.player.hp,650)
  c.player.hp=0;c.tick()
  assert.equal(c.player.hp,292)
  assert.deepEqual(c.supply.display(),[10,null])
  c.player.hp=0;strike(c,'railgun',3000);c.tick()
  assert.equal(c.result,'draw')
})
test('only boss HP and impact take missile and rail multipliers, awakening uses actual loss / 32',()=>{
  for(const id of Object.keys(config.weapons)){
    const c=fight(),mult=['micro_missile_pod','railgun'].includes(id)?2:1
    strike(c,id,32,5)
    c.tick()
    assert.equal(c.boss.hp,6000-32*mult)
    assert.equal(c.boss.stagger,5*mult)
    assert.equal(c.player.awaken.gauge,mult)
    c.boss.hp=16
    strike(c,id,100,20);c.tick()
    assert.equal(c.player.awaken.gauge,mult+.5)
  }
})
test('boss melee stops outside the larger body and still connects',()=>{
  const c=attack('slam',10)
  c.tick({pressed:['melee']})
  ticks(c,30)
  assert.ok(c.boss.hp<6000)
  assert.ok(c.mover.z-c.boss.mover.z>=3.5-1e-8)
})
test('collapse cancels attacks for exactly 180 ticks, takes full damage and clears impact',()=>{
  const c=attack('slam',10)
  strike(c,'railgun',135,200);c.tick()
  const b=c.boss,p={...b.mover}
  assert.equal(b.action,null)
  assert.equal(b.collapse,180)
  strike(c,'standard_rifle',75,35)
  ticks(c,179)
  assert.equal(b.hp,5655)
  assert.equal(b.collapse,1)
  assert.equal(b.stagger,400)
  c.tick()
  assert.equal(b.stagger,0)
  assert.deepEqual(b.mover,p)
  assert.equal(damage(c),0)
  c.tick()
  assert.notDeepEqual(b.mover,p)
})
test('impact waits 3 seconds and decays by 20 per second',()=>{
  const c=fight()
  strike(c,'standard_rifle',1,35);c.tick()
  ticks(c,180)
  assert.equal(c.boss.stagger,35)
  ticks(c,60)
  assert.ok(Math.abs(c.boss.stagger-15)<1e-6)
})
test('phase thresholds interrupt warning, never grant immunity, and pause for 90 ticks',()=>{
  const c=fight()
  for(const [phase,hp] of [[2,3900],[3,1800]]){
    c.boss.begin('fan',c.mover)
    strike(c,'standard_rifle',c.boss.hp-hp)
    c.tick()
    assert.equal(c.boss.action,null)
    assert.equal(c.boss.phase,phase)
    const p={...c.boss.mover}
    strike(c,'standard_rifle',1)
    ticks(c,90)
    assert.equal(c.boss.hp,hp-1)
    assert.deepEqual(c.boss.mover,p)
    c.tick()
    assert.notDeepEqual(c.boss.mover,p)
  }
})
test('warnings, recovery and intervals follow the normal attack table',()=>{
  for(const [kind,warn,recover] of [['fan',42,48],['slam',60,90],['rain',48,60],['beam',90,120]]){
    const c=attack(kind,kind==='slam'?10:100)
    ticks(c,warn-1)
    assert.equal(c.boss.snapshot().warning.left,1)
    assert.equal(damage(c)+c.shots.length,0)
    c.tick()
    if(kind==='fan')assert.equal(c.shots.length,5)
    if(kind==='rain'){
      assert.equal(c.shots.length,1)
      ticks(c,48)
      assert.equal(c.shots.length,8)
    }
    assert.equal(c.boss.recovery,recover)
    ticks(c,recover)
    assert.equal(c.boss.recovery,0)
    assert.equal(c.boss.wait,96)
    assert.deepEqual(c.boss.rules.interval,[96,78,60])
  }
})
test('fan hits once at distance, walking sideways escapes the whole arc',()=>{
  const idle=attack('fan'),walk=attack('fan')
  ticks(idle,110);ticks(walk,110,{x:1})
  assert.equal(damage(idle),45)
  assert.equal(damage(walk),0)
  assert.equal(walk.shots.length,5)
})
test('slam knocks down, ascent and an outward dash both avoid it',()=>{
  const idle=attack('slam',10)
  ticks(idle,60)
  assert.equal(damage(idle),150);assert.ok(idle.player.down)
  for(const z of [0,1]){
    const c=attack('slam',10)
    c.tick({z,boost:true,pressed:['boost']})
    ticks(c,59,{z,boost:true})
    assert.ok(z?c.mover.z-c.boss.mover.z>18:c.mover.y>=3)
    assert.equal(damage(c),0)
  }
})
test('stepping immediately after the final missile cuts the entire volley',()=>{
  const c=attack('rain'),idle=attack('rain')
  ticks(c,96)
  assert.equal(c.shots.length,8)
  c.tick({x:1,pressed:['step']})
  assert.ok(c.shots.every(s=>!s.guided))
  ticks(c,100);ticks(idle,196)
  assert.equal(damage(c),0)
  assert.equal(damage(idle),200)
})
test('beam follows until 24 ticks remain, then walking sideways is enough',()=>{
  const c=attack('beam'),idle=attack('beam')
  ticks(c,65,{x:1})
  assert.equal(c.boss.snapshot().warning.locked,false)
  c.tick()
  assert.ok(c.boss.snapshot().warning.locked)
  ticks(c,24,{x:1});ticks(idle,90)
  assert.equal(damage(c),0)
  assert.equal(damage(idle),160)
  const far=attack('beam',245)
  ticks(far,90)
  assert.equal(damage(far),0)
})
test('towers and raised guard block every attack, including shock and beam',()=>{
  for(const kind of ['fan','slam','rain','beam']){
    const d=kind==='slam'?16:60
    const wall=attack(kind,d),guard=attack(kind,d)
    wall.towers=[{x:0,z:0,r:2}]
    const end=kind==='rain'?190:kind==='fan'?110:90
    ticks(wall,end);ticks(guard,end,{guard:true})
    assert.equal(damage(wall),0,kind)
    assert.equal(damage(guard),0,kind)
    assert.ok(guard.thermal.heat>0)
  }
})
test('solo repeats by seed, observes distance, phase and consecutive attack limits',()=>{
  function run(seed){
    const c=fight(12,{seed}),out=[]
    for(const phase of [1,2,3]){
      c.boss.phase=phase
      for(let i=0;i<50;i++){
        c.boss.choose(c.mover)
        const kind=c.boss.action.w.id
        assert.ok(c.boss.repeats<=2)
        assert.ok(['fan','slam','rain','beam'].slice(0,phase+1).includes(kind))
        out.push(kind)
      }
    }
    return out
  }
  assert.deepEqual(run(1),run(1))
  assert.notDeepEqual(run(1),run(2))
  const c=fight()
  c.boss.choose(c.mover)
  assert.equal(c.boss.last,'fan')
})
test('idling loses in all arenas, including a tower directly in the way',()=>{
  for(const arena of [null,...Object.keys(config.arenas)])for(const d of [10,60,150,190]){
    const c=fight(d,{arena,seed:d})
    let still=0
    while(!c.result&&c.time<12000){
      c.tick()
      const b=c.boss,p=b.mover
      const blocked=c.towers.some(t=>Math.hypot(t.x-p.x,t.z-p.z)<t.r+b.radius+1)
      still=blocked&&!b.recovery&&!b.action&&Math.hypot(p.x-b.previous.x,p.z-b.previous.z)<.05?still+1:0
      assert.ok(still<=180)
    }
    assert.equal(c.result,'loss',arena+' '+d)
  }
})
test('boss config is frozen per match and rejects invalid geometry, damage, phase and beam',()=>{
  for(const bad of [{radius_m:7},{height_m:42},{fan:{...config.ext.boss.fan,damage:47}},
    {beam:{...config.ext.boss.beam,lock_sec:.2}},{phase_hp_ratios:[.3,.65]},
    {weapon_mult:{railgun:.9,micro_missile_pod:2}}]){
    const e=JSON.parse(read('runtime_ext'))
    Object.assign(e.boss,bad)
    assert.throws(()=>createConfig(read('combat_balance'),JSON.stringify(e)),/boss/)
  }
  const c=fight(),e=JSON.parse(read('runtime_ext'))
  e.boss.max_hp=7000
  const next=createConfig(read('combat_balance'),JSON.stringify(e))
  c.useConfig(next);c.tick()
  assert.equal(c.boss.maxHp,6000)
  assert.equal(new CombatCore(next,{boss:true}).boss.maxHp,7000)
})
