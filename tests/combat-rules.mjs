import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'

const read=name=>fs.readFileSync(new URL('../data/ironframe_'+name+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext'))
const duel=(weapon='standard_rifle',distance=60,more={})=>new CombatCore(config,{weapon,distance,...more})
const run=(c,n,own={},foe={})=>{for(let i=0;i<n;i++)c.tick(own,foe)}
const fire={pressed:['fire']},melee={pressed:['melee']}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' is not '+b)

test('one shot heats a redlined target once, however many projectiles hit',()=>{
  for(const [weapon,distance,damage] of [['auto_shotgun',15,108],['micro_missile_pod',60,112],['standard_rifle',50,75],['railgun',100,135]]){
    const c=duel(weapon,distance)
    // Redlined heat does not cool in the air.
    Object.assign(c.enemy.thermal,{heat:90,airborne:true,state:'Airborne'});c.enemy.mover.y=.5
    c.enemy.mover.fly=()=>{}
    c.tick(fire);run(c,110)
    assert.equal(650-c.enemy.hp,damage,weapon)
    near(c.enemy.thermal.heat,96)
    run(c,300);c.tick(fire);run(c,110)
    assert.equal(c.enemy.thermal.heat===96,false,weapon+' second shot')
  }
})

test('a volley that overheats its target still deals all of its damage',()=>{
  const c=duel('auto_shotgun',15);c.enemy.thermal.heat=95;c.enemy.thermal.coolDelay=99
  c.tick(fire);run(c,20)
  assert.equal(c.enemy.thermal.isOverheated,true);assert.equal(c.enemy.hp,650-108)
})

test('landing recovery never overlaps a lunge',()=>{
  for(const [height,distance] of [[.5,34],[3,34],[3,60],[12,30],[30,20]]){
    const c=duel('standard_rifle',distance)
    c.mover.y=height;Object.assign(c.thermal,{airborne:true,state:'Airborne',heat:50})
    c.tick(melee)
    let vent=0,x=c.mover.x,z=c.mover.z
    for(let i=0;i<260;i++){
      const before=c.thermal.state
      c.tick({x:1})
      if(before==='LandingVent'){vent++;assert.deepEqual([c.mover.x,c.mover.z],[x,z],height+' / '+distance)}
      x=c.mover.x;z=c.mover.z
    }
    assert.equal(vent,21,height+' / '+distance)
  }
})

test('a lunge from the air still reaches a target on the ground',()=>{
  const c=duel('standard_rifle',25);c.mover.y=6
  Object.assign(c.thermal,{airborne:true,state:'Airborne'})
  c.tick(melee);run(c,60);assert.equal(c.enemy.hp,570)
})

test('a step or dash cancels an attack for six extra heat',()=>{
  for(const [start,cost] of [[fire,3],[melee,8]])for(const [kind,raw,state] of [['step',18,'ChaffStep'],['boost',12,'BoostDash']]){
    const c=duel('standard_rifle',30);c.tick(start);c.tick()
    c.tick({x:1,boost:kind==='boost',pressed:[kind]})
    assert.equal(c.thermal.state,state);near(c.thermal.heat,cost+raw+6)
    assert.equal(c.player.weapon.attack,null)
    run(c,60);assert.equal(c.enemy.hp,650);assert.equal(c.serial,0)
  }
})

test('the frame multiplier covers the cancel heat, and two causes charge it once',()=>{
  const c=duel('standard_rifle',60,{frame:'heavy_firepower'})
  c.tick({x:1,boost:true,pressed:['boost']});c.tick({x:1,boost:true,pressed:['fire']})
  c.tick({x:1,boost:true,pressed:['step']});near(c.thermal.heat,(12+3+18+6)*1.15)
})

test('a cancelled missile volley keeps the missiles already in the air',()=>{
  const c=duel('micro_missile_pod',85);c.tick(fire);run(c,8)
  const sent=c.serial;assert.ok(sent>0&&sent<4)
  c.tick({x:1,pressed:['step']});run(c,20);assert.equal(c.serial,sent)
})

test('a lunge cannot be cancelled to skip the landing it owes',()=>{
  const c=duel('standard_rifle',60);c.mover.y=.2
  Object.assign(c.thermal,{airborne:true,state:'Airborne'})
  c.tick(melee)
  c.mover.y=0;c.tick({x:1,pressed:['step']})
  assert.notEqual(c.thermal.state,'ChaffStep')
})

test('finished attacks cost nothing extra and climbing does not cancel a shot',()=>{
  const c=duel();c.tick(fire);run(c,16);const heat=c.thermal.heat
  c.tick({x:1,pressed:['step']});near(c.thermal.heat,heat+18)
  const d=duel();d.tick(fire);d.tick({boost:true,pressed:['boost']});run(d,10,{boost:true});assert.equal(d.serial,1)
  const m=duel('standard_rifle',30);m.tick(melee);m.tick({boost:true,pressed:['boost']})
  assert.notEqual(m.thermal.state,'AerialAscent')
})

test('an emergency frame picked for practice rounds its HP down',()=>{
  assert.equal(duel('standard_rifle',60,{frame:'stripped_emergency'}).player.maxHp,292)
})
