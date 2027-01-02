import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'
import {practiceCommand} from '../dist/v2/combat/bot.js'
const read=id=>readFileSync(new URL('../data/ironframe_'+id+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext'))
function trace(boss,teamSize,arena,seed,level){
  const c=new CombatCore(config,{boss,teamSize,arena,seed,level,distance:boss?30:60,
    styles:['balanced','sniper','rusher','bombard']})
  const hash=createHash('sha256')
  while(!c.result&&c.time<21600){
    c.tick(practiceCommand(c,0))
    hash.update(JSON.stringify([c.snapshot(),c.events]))
  }
  return [c.time,c.result,hash.digest('hex')]
}

test('PvP and normal solo boss reproduce the 7-2 tick and event traces',()=>{
  const cases=[[false,1,"downtown",47,"hard"],[false,2,"pillar_plaza",29,"easy"],[true,1,null,47,"normal"],[true,1,"downtown",29,"normal"]]
  const expected=[
    [5744,'loss','11b4a510de87d883e975d1ef079f8a4362504e24d97169b4e9a9fde436334f1d'],
    [2981,'win','d1a9d39ff37c1ca4066ea8c3600d74fed92c0fc383db8c2f1239cc538618b663'],
    [11312,'win','b5625938b23fb4cb6dc3f0c31ef4cface0671bd3d982f6dd9468305c9350882f'],
    [12016,'win','7f8a1003183be9b4e0118d58fd61df08810b662e874c60865506a84784581c6a']
  ]
  assert.deepEqual(cases.map(args=>trace(...args)),expected)
})

const team=options=>new CombatCore(config,{boss:true,teamSize:2,...options})
function tick(c,n,command={}){
  while(n--)c.tick(command)
}

test('both pilots have the same supply pool and retain the selected frame and style rules',()=>{
  const c=team({allyFrame:'heavy_firepower',styles:[,,'sniper'],level:'hard'})
  assert.deepEqual(c.teams,[[0,2],[1]])
  assert.equal(c.units.length,3)
  assert.equal(c.enemy.maxHp,9000)
  assert.equal(c.units[2].hp,820)
  assert.equal(c.units[2].weapon.id,'railgun')
  assert.equal(c.bots[2].level.id,'normal')
  c.units[2].hp=0
  tick(c,1)
  assert.deepEqual(c.snapshot().supply,[45,null])
  c.player.hp=0
  tick(c,1)
  assert.equal(c.result,'loss')
})

test('difficulty changes the exact warning multiplier, intervals and projectile counts in both modes',()=>{
  const table={easy:[1.3,1.4,3,4],normal:[1,1,5,8],hard:[.8,.75,5,8]}
  for(const teamSize of [1,2])for(const [level,[warning,interval,fanCount,rainCount]] of Object.entries(table)){
    const c=new CombatCore(config,{boss:true,teamSize,level}),r=c.boss.rules,base=config.boss
    for(const [id,a] of Object.entries(r.attacks)){
      assert.equal(a.warning,Math.round(a.warning_sec*warning*60))
      assert.equal(a.damage,base.attacks[id].damage)
    }
    assert.deepEqual(r.interval,base.interval_sec.map(s=>Math.max(1,Math.round(s*interval*(teamSize===2?base.team_interval_mult:1)*60))))
    assert.equal(r.attacks.fan.count,fanCount)
    assert.equal(r.attacks.rain.count,rainCount)
    assert.equal(r.lock,24)
    assert.equal(c.boss.hp,teamSize===2?9000:6000)
  }
})

test('the boss alternates target before a third consecutive warning and seeded repeats match',()=>{
  const run=seed=>{
    const c=team({seed,arena:'downtown',level:'hard',styles:[,,'bombard']})
    const targetHistory=[],hash=createHash('sha256')
    while(!c.result&&c.time<36000){
      c.tick(practiceCommand(c,0))
      hash.update(JSON.stringify([c.snapshot(),c.events]))
      for(const e of c.events){
        if(e.type!=='bossWarning')continue
        assert.notDeepEqual(targetHistory.slice(-2),[e.target,e.target])
        targetHistory.push(e.target)
      }
    }
    assert.ok(c.result)
    assert.ok(targetHistory.length>5)
    assert.equal(new Set(targetHistory).size,2)
    return hash.digest('hex')
  }
  assert.equal(run(27),run(27))
  assert.notEqual(run(27),run(28))
})

test('damage from the two pilots combines on the boss and the ally activates awakening',()=>{
  const c=team(),ally=c.units[2]
  const w=config.weapons.standard_rifle
  c.boss.hits.push({w,damage:80,stagger:35,owner:0},{w,damage:160,stagger:70,owner:2})
  c.tick()
  assert.equal(c.boss.hp,8760)
  assert.equal(c.boss.stagger,105)
  assert.equal(ally.awaken.gauge,5)
  assert.equal(c.player.awaken.gauge,2.5)
  ally.awaken.charge(3200,true)
  ally.hp=300
  assert.ok(practiceCommand(c,2).pressed.includes('awaken'))
  c.tick()
  assert.ok(c.events.some(e=>e.type==='awaken'&&e.slot===2))
  assert.equal(ally.awaken.left,479)
})

test('ally decisions wait for the normal reaction delay, then use each warning response',()=>{
  for(const kind of ['fan','slam','rain','beam']){
    const c=team({level:'hard',distance:16}),ally=c.units[2],boss=c.boss
    ally.mover.x=boss.mover.x
    boss.target=2
    boss.begin(kind,ally.mover,c.time)
    const bot=c.bots[2],delay=bot.level.reaction
    bot.command=()=>({})
    bot.side=1
    for(let i=0;i<delay;i++){
      const foe=c.seen(1,delay)
      assert.equal(bot.bossEvasion(c,ally,foe),null)
      c.tick()
    }
    // The warning first lands in the history at the beginning of tick 1.
    c.tick()
    const foe=c.seen(1,delay)
    assert.equal(foe.telegraph.kind,kind)
    const cmd=bot.bossEvasion(c,ally,foe)
    assert.ok(cmd)
    if(kind==='slam')assert.ok(cmd.boost)
    else if(kind==='rain'){
      assert.ok(!cmd.pressed?.includes('step'))
      c.time=foe.telegraph.fireAt+boss.rules.volley+1
      assert.deepEqual(bot.bossEvasion(c,ally,foe).pressed,['step'])
    }else assert.ok(Math.abs(cmd.x)>.9)
  }
})
test('all four attacks can be dodged on hard, in solo and with an ally',()=>{
  function attack(teamSize,kind,distance){
    const c=new CombatCore(config,{boss:true,teamSize,distance,level:'hard'})
    c.mover.x=0
    if(teamSize===2)c.bots[2].command=()=>({})
    c.boss.begin(kind,c.mover,c.time)
    return c
  }
  for(const teamSize of [1,2]){
    const fan=attack(teamSize,'fan',60)
    const warning=fan.boss.action.w.warning
    tick(fan,teamSize===2?warning-fan.boss.fanLock:0)
    tick(fan,104,{x:1})
    assert.equal(fan.player.hp,fan.player.maxHp,'fan '+teamSize)

    for(const z of [0,1]){
      const slam=attack(teamSize,'slam',10)
      slam.tick({boost:true,pressed:['boost'],z})
      tick(slam,slam.boss.rules.attacks.slam.warning-1,{boost:true,z})
      assert.equal(slam.player.hp,slam.player.maxHp,'slam '+teamSize)
    }

    const rain=attack(teamSize,'rain',85)
    tick(rain,rain.boss.rules.attacks.rain.warning+rain.boss.rules.volley)
    assert.equal(rain.shots.length,8)
    rain.tick({x:1,pressed:['step']})
    assert.ok(rain.shots.every(b=>!b.guided))
    tick(rain,135)
    assert.equal(rain.player.hp,rain.player.maxHp,'rain '+teamSize)

    const beam=attack(teamSize,'beam',60)
    tick(beam,beam.boss.rules.attacks.beam.warning-24)
    assert.ok(beam.snapshot().enemy.warning.locked)
    tick(beam,24,{x:1})
    assert.equal(beam.player.hp,beam.player.maxHp,'beam '+teamSize)
  }
})
