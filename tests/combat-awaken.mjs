import test from 'node:test'
import assert from 'node:assert/strict'
import {InputState} from '../dist/v2/duel/input.js'
import {react} from '../dist/v2/duel/feel.js'
import {sounds} from '../dist/v2/duel/sound.js'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'
import {practiceCommand} from '../dist/v2/combat/bot.js'
const read=id=>readFileSync(new URL('../data/ironframe_'+id+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext'))
function baseline(teamSize,awakening=false){
  const c=new CombatCore(config,{teamSize,distance:60,arena:'downtown',level:'hard',styles:['balanced','sniper','rusher','bombard'],seed:39,awakening})
  const hash=createHash('sha256')
  while(!c.result&&c.time<18000){
    c.tick(practiceCommand(c,0))
    hash.update(JSON.stringify([c.snapshot(),c.events]))
  }
  return [c.time,c.result,hash.digest('hex')]
}

// Captured on ea659b3, before awakening. Include every tick, not only the result.
test('disabled matches the pre-awakening 1v1 and 2v2 traces',()=>{
  assert.deepEqual(baseline(1),[6309,'loss','195d3328ce9208767f21b31a467ab60a63703ec39c99538c5defcca4a6607e59'])
  assert.deepEqual(baseline(2),[3420,'loss','9ac478edff74c6a0dcbdd5932b1c7f8c286c5f8925e8de95c9bc975e9876d8cd'])
})
test('enabled 1v1 and 2v2 match every tick from 5ee426b before solo boss support',()=>{
  assert.deepEqual(baseline(1,true),[6360,'loss','79db09d1a6407d956f448f6470c9b40b40ecb9688d6f6a85099747cfa0aa3246'])
  assert.deepEqual(baseline(2,true),[2369,'loss','71dc5c0902477f69e1399bbea3c1fa500ae593272cfa5eba0c017babdd044711'])
})
const duel=(options={})=>new CombatCore(config,{teamSize:1,...options})
const wake={pressed:['awaken']}
const hit=(owner,damage,stagger=0)=>({owner,damage,stagger,w:config.weapons.standard_rifle})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b)

test('charge counts actual HP by shooter, keeps fractions and survives a replacement',()=>{
  const c=duel({teamSize:2}),a=c.player.awaken
  assert.equal(a.gauge,0)
  c.player.hp=24
  c.player.hits.push(hit(1,10),hit(3,100),hit(1,100))
  c.tick({},{})
  assert.equal(c.player.sortie,1)
  assert.equal(c.player.awaken.gauge,3)
  assert.equal(c.units[1].awaken.gauge,10/16)
  assert.equal(c.units[3].awaken.gauge,14/16)
  c.player.hits.push(hit(1,32))
  c.tick({},{})
  assert.equal(a.gauge,3)
  a.charge(800,false)
  assert.equal(a.gauge,100)
})
test('guards, knockdowns and rising protection give neither pilot charge',()=>{
  for(const state of ['guard','down','rise']){
    const c=duel()
    if(state==='guard'){c.thermal.startGuard();c.thermal.age=config.ticks.guardDeploy}
    else c.player[state]=1
    c.player.hits.push(hit(1,32))
    c.tick({guard:true},{})
    assert.deepEqual(c.units.map(u=>u.awaken.gauge),[0,0])
  }
})
test('activation clears shutdown, stun, chain and reload without altering HP or stagger',()=>{
  const c=duel(),u=c.player,w=u.weapon
  u.awaken.charge(800,false)
  c.thermal.addHeat(100,'action')
  u.stun=20;u.chain=2;u.hp=200;u.stagger=24;u.delay=10
  w.ammo=0;w.reload=80;w.cooldown.fire=w.cooldown.melee=5
  c.tick(wake,{})
  assert.deepEqual([u.hp,u.stagger,u.chain,u.stun,c.thermal.state,c.thermal.heat,w.reload,w.ammo,w.cooldown.fire,w.cooldown.melee],
    [200,24,0,0,'WalkIdle',0,0,config.weapons[w.id].magazine,0,0])
  assert.equal(u.guarded,false)
  assert.equal(u.awaken.left,479)
  const effect=react(c.events)
  assert.equal(effect.holds.size,0)
  assert.equal(effect.shake,.3)
  assert.ok(effect.buzz>0&&sounds.awaken)
  assert.deepEqual(effect.sounds.map(s=>s.name),['awaken'])
})
test('all 480 ticks allow damage and stun but no charge in either direction',()=>{
  const c=duel(),a=c.player.awaken
  a.charge(800,false)
  for(let i=1;i<=480;i++){
    if(i===1||i===480){
      c.player.hits.push(hit(1,16,1000))
      c.enemy.hits.push(hit(0,16))
    }
    c.tick(wake,{})
    if(i===1)assert.ok(c.player.stun)
    assert.equal(a.left,480-i)
    assert.equal(a.gauge,0)
  }
  assert.equal(c.player.hp,c.player.maxHp-32)
  assert.equal(c.enemy.awaken.gauge,6)
  c.player.hits.push(hit(1,16))
  c.tick({},{})
  assert.equal(a.gauge,2)
})
test('death while active ends the effect and leaves an empty gauge',()=>{
  const c=duel()
  c.player.awaken.charge(800,false)
  c.player.hits.push(hit(1,999))
  c.tick(wake,{})
  assert.equal(c.player.sortie,1)
  assert.equal(c.player.awaken.left+c.player.awaken.gauge,0)
})
test('no activation or queued press during knockdown, landing, death or partial charge',()=>{
  for(const block of ['down','landing','dead','partial']){
    const c=duel(),u=c.player
    u.awaken.charge(block==='partial'?799:800,false)
    if(block==='down')u.down=1
    if(block==='landing')c.thermal.enter('LandingVent',1)
    if(block==='dead')u.hp=0
    c.tick(wake,{})
    assert.ok(!c.events.some(e=>e.type==='awaken'))
    c.player.awaken.charge(1,false)
    c.tick({},{})
    assert.ok(c.player.awaken.full)
  }
})
test('training refills on expiry, only action heat is halved and redline never stacks',()=>{
  const c=new CombatCore(config,{distance:60}),a=c.player.awaken
  assert.equal(a.full,true)
  c.tick({x:1,boost:true,pressed:['awaken','boost']})
  assert.equal(c.thermal.heat,6)
  c.thermal.addHeat(10,'guard')
  c.thermal.addHeat(6,'redline_hit')
  assert.equal(c.thermal.heat,22)
  for(let i=0;i<config.ticks.dashStartup;i++)c.tick({x:1,boost:true})
  const x=c.mover.x
  c.thermal.heat=80
  c.tick({x:1,boost:true})
  near(c.thermal.heat,80+7/60)
  near((c.mover.x-x)*60,30.8)
  while(c.time<480)c.tick()
  assert.ok(a.full)
  c.tick(wake)
  assert.equal(a.left,479)
})
test('the current shot continues unchanged, and a fresh shot costs half heat',()=>{
  const c=new CombatCore(config,{distance:60})
  c.tick({pressed:['fire']})
  const shot=c.player.weapon.attack
  c.tick(wake)
  assert.equal(c.player.weapon.attack,shot)
  assert.equal(shot.hit.damage,config.weapons.standard_rifle.damage)
  while(c.player.weapon.attack)c.tick()
  c.tick({pressed:['fire']})
  near(c.thermal.heat,1.5)
  assert.equal(c.player.weapon.attack.hit.damage,shot.hit.damage)
})
test('bot timing uses full duration, heat or HP, and hard reaction ticks',()=>{
  for(const level of ['easy','normal','hard']){
    const c=duel({level}),u=c.enemy,a=u.awaken
    a.charge(800,false)
    const wants=()=>practiceCommand(c,1).pressed?.includes('awaken')??false
    assert.ok(!wants())
    if(level==='easy'){
      for(let i=0;i<299;i++)a.finishTick(u)
      assert.ok(!wants())
      a.finishTick(u)
    }else if(level==='normal'){
      u.thermal.heat=70
      assert.ok(wants())
      u.thermal.heat=0
      u.hp=u.maxHp/2
    }else{
      u.stun=20
      for(let i=1;i<config.levels.hard.reaction;i++)a.finishTick(u)
      assert.ok(!wants())
      a.finishTick(u)
    }
    assert.ok(wants())
  }
})
test('independent press, no repeat from a held key or pointer',()=>{
  const state=new InputState()
  state.hold(1,'guard');state.hold(2,'awaken');state.hold('KeyI','awaken')
  assert.deepEqual(state.take().pressed,['awaken'])
  state.release(2)
  assert.deepEqual(state.take().pressed,[])
  assert.ok(state.on('guard'))
})
test('validate ranges, reject dashes at melee speed, defer a new config to the next match',()=>{
  const edit=change=>{
    const ext=JSON.parse(read('runtime_ext'))
    Object.assign(ext.awakening,change)
    return createConfig(read('combat_balance'),JSON.stringify(ext))
  }
  for(const bad of [{hp_lost_per_point:0},{hp_dealt_per_point:-1},{duration_sec:.001},{action_heat_mult:1.1},
    {trigger_heat:101},{trigger_hp_ratio:2},{enabled:'on'},{dash_speed_mult:1.16}])assert.throws(()=>edit(bad),/awakening/)
  const next=edit({enabled:false})
  const c=duel()
  c.useConfig(next)
  c.player.hp=0
  c.tick({},{})
  assert.ok(c.player.awaken)
  assert.equal(new CombatCore(next).snapshot().unit.awakening,undefined)
})
