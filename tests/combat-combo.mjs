import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createConfig,ConfigError} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'

const read=name=>fs.readFileSync(new URL('../data/ironframe_'+name+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext'))
const duel=(distance=10,more={})=>new CombatCore(config,{distance,...more})
const melee={pressed:['melee']},step={x:1,pressed:['step']}
const run=(c,n,own={},foe={})=>{for(let i=0;i<n;i++)c.tick(own,foe)}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' is not '+b)
// Ticks until the target loses HP. The command is held back to one press.
function land(c,foe={},limit=70){
  const hp=c.enemy.hp
  for(let i=1;i<=limit;i++){c.tick({},foe);if(c.enemy.hp<hp)return i}
  return null
}
function strike(c,wait=0,foe={}){
  run(c,wait,{},foe)
  const hp=c.enemy.hp
  c.tick(melee,foe)
  return c.enemy.hp<hp?0:land(c,foe)
}
const hit=(w,more={})=>({w:config.weapons[w],damage:1,stagger:0,...more})
const fists={w:config.strikes[2],damage:1,stagger:0}

test('three presses deal 80, 70 and 110, cost 24 heat and end in a knockdown',()=>{
  const c=duel()
  strike(c);assert.equal(c.enemy.hp,570);assert.equal(c.enemy.stun,30)
  strike(c,5);assert.equal(c.enemy.hp,500);assert.equal(c.enemy.stun,30)
  assert.equal(c.snapshot().unit.attack.stage,2)
  strike(c,5);assert.equal(c.enemy.hp,390);assert.equal(c.enemy.stun,0);assert.equal(c.enemy.down,48)
  near(c.thermal.heat,24)
  assert.equal(c.snapshot().unit.attack.recovery,30)
})
test('the follow-up window is 6 to 18 ticks and always beats the hit stun',()=>{
  for(const wait of [0,5,17,18]){
    const c=duel();strike(c)
    let free=false
    run(c,wait,{},{x:1})
    c.tick(melee,{x:1})
    const x=c.enemy.mover.x
    for(let i=0;i<60&&c.enemy.hp===570;i++){c.tick({},{x:1});if(c.enemy.mover.x!==x)free=true}
    if(wait<18){assert.equal(c.enemy.hp,500,'press after '+wait);assert.equal(free,false)}
    else assert.equal(c.enemy.hp,570,'too late to follow up')
  }
  const late=duel();strike(late);run(late,18);late.tick(melee)
  assert.notEqual(late.player.weapon.attack?.stage,2)
})
test('a fresh strike cannot hit a held target, however long the first lunge was',()=>{
  for(const distance of [3,10,20,34])for(let wait=18;wait<32;wait++){
    const c=duel(distance);strike(c)
    run(c,wait,{},{z:1})
    c.tick(melee,{z:1})
    for(let i=0;i<14;i++){
      const held=c.enemy.stun>0,hp=c.enemy.hp
      c.tick({},{z:1})
      assert.ok(!held||c.enemy.hp===hp,distance+' m, pressed after '+wait)
    }
  }
})
test('the next strike never starts before six ticks',()=>{
  const c=duel();strike(c)
  for(let i=1;i<=6;i++){c.tick(melee);assert.equal(c.player.weapon.attack.stage,i<6?1:2)}
})
test('a miss or a raised guard ends the chain with its full recovery',()=>{
  const g=duel();run(g,6,{},{guard:true})
  g.tick(melee,{guard:true})
  let started=0
  for(let i=0;i<30;i++){g.tick(melee,{guard:true});if(g.player.weapon.attack?.stage>1)started++}
  assert.equal(started,0);assert.equal(g.enemy.hp,650);assert.equal(g.enemy.stun,0)
  const m=duel(60)
  m.tick(melee);for(let i=0;i<32;i++){m.tick(melee);assert.notEqual(m.player.weapon.attack?.stage,2)}
})
test('the cooldown runs from the start of the last strike',()=>{
  const c=duel();strike(c);strike(c,5)
  const before=c.player.weapon.cooldown.melee
  assert.ok(before>25&&before<=36)
  run(c,19);assert.equal(c.player.weapon.attack,null)
  c.tick(melee);assert.equal(c.player.weapon.attack,null,'still cooling down')
})
test('a step after a hit restarts the chain while the target is held',()=>{
  const c=duel();strike(c)
  c.tick(step,{x:1});run(c,14,{},{x:1})
  strike(c,0,{x:1});assert.equal(c.enemy.hp,490)
  strike(c,5,{x:1});assert.equal(c.enemy.hp,420)
  assert.equal(c.enemy.down,0)
  strike(c,5,{x:1});assert.equal(c.enemy.hp,310);assert.equal(c.enemy.down,48)
  near(c.thermal.heat,56)
  const two=duel();strike(two);strike(two,5);two.tick(step);run(two,14)
  strike(two);assert.equal(two.enemy.down,0)
  strike(two,5);assert.equal(two.enemy.hp,350);assert.equal(two.enemy.down,48,'the fourth hit always knocks down')
})
test('every step direction can still reconnect in time',()=>{
  for(const dir of [{x:1},{x:-1},{z:1},{z:-1},{}]){
    const c=duel();strike(c)
    c.tick({...dir,pressed:['step']},{x:1});run(c,14,{},{x:1})
    const x=c.enemy.mover.x
    strike(c,0,{x:1});assert.equal(c.enemy.hp,490);assert.equal(c.enemy.mover.x,x)
  }
})
test('a dash cancel and a whiffed step keep the cooldown',()=>{
  const d=duel();strike(d);d.tick({x:1,boost:true,pressed:['boost']})
  assert.ok(d.player.weapon.cooldown.melee>0)
  const w=duel(60);w.tick(melee);run(w,5);w.tick(step);assert.ok(w.player.weapon.cooldown.melee>20)
})
test('a strike interrupts the action of its target, and the longer stun wins',()=>{
  const c=duel(6)
  c.tick(melee);run(c,2)
  let fired=c.serial
  c.enemy.stun=0
  const r=duel();r.enemy.stagger=70;r.enemy.delay=90;strike(r)
  assert.equal(r.enemy.stun,42,'35 more stagger reaches 100')
  const a=duel(3);a.tick(melee,{})
  for(let i=0;i<5;i++)a.tick({},i===3?{pressed:['fire']}:{})
  a.tick();assert.equal(a.enemy.hp,570);assert.equal(a.enemy.weapon.attack,null)
  assert.ok(a.serial<=1&&fired===0)
})
test('a downed unit takes nothing for 48 ticks and 30 more after it rises',()=>{
  const c=duel(60);c.enemy.thermal.heat=90
  c.enemy.hits.push(fists);c.tick()
  assert.equal(c.enemy.down,48);assert.equal(c.enemy.hp,649)
  let locked=0
  for(let i=0;i<78;i++){
    const x=c.enemy.mover.x
    c.enemy.hits.push(hit('railgun',{damage:50,stagger:100}))
    c.tick({},{x:1})
    if(c.enemy.mover.x===x)locked++
    assert.equal(c.enemy.hp,649);assert.equal(c.enemy.stagger,0);assert.ok(c.enemy.thermal.heat<=96)
  }
  assert.equal(locked,48)
  c.enemy.hits.push(hit('railgun',{damage:50}));c.tick();assert.equal(c.enemy.hp,599)
})
test('attacking gives up the protection, moving does not',()=>{
  for(const [foe,hp] of [[{pressed:['fire']},600],[melee,600],[{x:1,pressed:['step']},650],[{guard:true},650],[{x:1,boost:true,pressed:['boost']},650]]){
    const c=duel(60);c.enemy.down=1;c.tick()
    assert.equal(c.enemy.rise,30)
    c.enemy.hits.push(hit('railgun',{damage:50}));c.tick({},foe)
    assert.equal(c.enemy.hp,hp,JSON.stringify(foe))
  }
})
test('a knockdown in the air falls fast, skips the landing vent and then lies still',()=>{
  for(const [y,limit] of [[5,15],[35,67]]){
    const c=duel(60),e=c.enemy
    e.mover.y=y;Object.assign(e.thermal,{airborne:true,state:'Airborne',heat:50})
    e.hits.push(fists);c.tick()
    let n=0
    while(e.mover.y>0&&n<200){c.tick({},{x:1,boost:true,pressed:['boost']});n++;assert.equal(e.mover.x,0)}
    assert.ok(n<=limit,y+' m took '+n)
    assert.equal(e.thermal.state,'WalkIdle');assert.ok(e.thermal.heat>=49)
    run(c,46);assert.equal(e.down,1);assert.equal(e.hp,649)
    c.tick();assert.equal(e.down,0);assert.equal(e.rise,30)
  }
})
test('overheat keeps running through a knockdown',()=>{
  const c=duel(60),e=c.enemy
  e.thermal.addHeat(100,'action');e.hits.push(fists);c.tick()
  assert.equal(e.thermal.state,'OverheatShutdown')
  run(c,48);assert.equal(e.down,0);assert.equal(e.thermal.isOverheated,true)
  run(c,20);assert.equal(e.thermal.isOverheated,false)
})
test('four attacks on a held target knock it down, counting a volley once',()=>{
  const c=duel(60),e=c.enemy
  e.hits.push(hit('railgun',{stagger:100}));c.tick();assert.equal(e.stun,42)
  const pellets=hit('auto_shotgun');for(let i=0;i<6;i++)e.hits.push(pellets)
  c.tick();assert.equal(e.chain,2)
  const missiles=hit('micro_missile_pod')
  for(let i=0;i<4;i++){e.hits.push(missiles);c.tick()}
  assert.equal(e.chain,3);assert.equal(e.down,0)
  e.hits.push(hit('standard_rifle'));c.tick();assert.equal(e.down,48)
  const f=duel(60);f.enemy.hits.push(hit('railgun',{stagger:100}));f.tick();run(f,42)
  assert.equal(f.enemy.chain,1,'held until it has had a tick to act');f.tick();assert.equal(f.enemy.chain,0)
})
test('two attackers cannot hold one unit for ever',()=>{
  const c=new CombatCore(config,{teamSize:2}),e=c.units[1]
  let held=0,longest=0
  for(let i=0;i<1200&&e===c.units[1];i++){
    e.hp=650
    if(i%20===0)e.hits.push(hit('railgun',{stagger:100}))
    c.tick({},{x:1})
    held=e.stun?held+1:0;longest=Math.max(longest,held)
    if(!c.units.every(u=>u.hp))break
  }
  assert.ok(longest<=62,'held for '+longest)
})
test('opposing strikes on the same tick stop both chains',()=>{
  const c=duel(10)
  for(let i=0;i<40;i++)c.tick(melee,melee)
  assert.equal(c.player.hp,c.enemy.hp);assert.ok(c.player.hp<650)
  const d=duel(10);d.tick(melee,melee)
  while(d.enemy.hp===650)d.tick()
  assert.equal(d.player.stun,30);assert.equal(d.enemy.stun,30)
  assert.equal(d.player.weapon.attack,null);assert.equal(d.enemy.weapon.attack,null)
})
test('redline scales every strike and heats its victim once per strike',()=>{
  const c=duel();c.thermal.heat=80;c.thermal.coolDelay=99;strike(c);assert.equal(c.enemy.hp,650-96)
  const v=duel();v.enemy.thermal.heat=82;v.enemy.thermal.coolDelay=999
  strike(v);near(v.enemy.thermal.heat,88);v.enemy.thermal.coolDelay=99;strike(v,5);near(v.enemy.thermal.heat,94)
})
test('a killing blow does not leave a body that can rise',()=>{
  const c=duel(60);c.enemy.hp=1;c.enemy.hits.push(fists);c.tick()
  assert.equal(c.enemy.hp,0);assert.equal(c.enemy.down,0)
  const m=new CombatCore(config,{teamSize:1});m.enemy.down=20;m.enemy.hp=0;m.tick({},{})
  assert.equal(m.enemy.down,0);assert.equal(m.enemy.shield,120)
})
test('targets on the ground come last and bots finish their chain',()=>{
  const c=new CombatCore(config,{teamSize:2})
  c.enemy.hits.push(fists);c.tick({},{});assert.equal(c.enemy.slot,3)
  const b=new CombatCore(config,{teamSize:1,distance:10,styles:[,'rusher']})
  let stage=0
  for(let i=0;i<600&&stage<3;i++){b.tick({});stage=Math.max(stage,b.enemy.weapon.attack?.stage??0)}
  assert.equal(stage,3)
})
test('numbers that would let a target slip out of a chain are rejected',()=>{
  const bad=change=>{const e=JSON.parse(read('runtime_ext'));change(e);return ()=>createConfig(read('combat_balance'),JSON.stringify(e))}
  for(const change of [e=>{e.melee.hitstun_sec=.4},e=>{e.melee.chain_max_sec=.4},e=>{e.melee.chain_min_sec=.35},e=>{e.down.max_chain_hits=0},
    e=>{e.melee.followups[0].knockdown='yes'},e=>{delete e.down}])assert.throws(bad(change),ConfigError)
})
