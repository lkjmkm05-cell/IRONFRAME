import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {ConfigError,createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'
import {Bot,practiceCommand,random} from '../dist/v2/combat/bot.js'

const read=name=>fs.readFileSync(new URL('../data/ironframe_'+name+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext'))
const styles=Object.keys(config.styles),arenas=[...Object.keys(config.arenas),null]
// 0번 자리도 봇에게 맡긴다.
function duel([levelA,styleA],[levelB,styleB],seed,arena,limit=18000,watch){
  const c=new CombatCore(config,{teamSize:1,distance:60,arena,weapon:config.styles[styleA].weapon,level:levelB,styles:[styleA,styleB],seed})
  c.bots[0]=new Bot(0,config.levels[levelA],config.styles[styleA],seed)
  while(!c.result&&c.time<limit){c.tick(practiceCommand(c,0));watch?.(c)}
  return c
}
test('the same seed repeats a match and another seed changes it',()=>{
  const run=seed=>{const c=duel(['hard','rusher'],['normal','sniper'],seed,'downtown');return [c.time,c.result,JSON.stringify(c.snapshot())]}
  assert.deepEqual(run(4),run(4));assert.notDeepEqual(run(4),run(5))
  const r=random(3),values=Array.from({length:2000},r)
  assert.ok(values.every(v=>v>=0&&v<1));assert.ok(Math.abs(values.reduce((a,b)=>a+b)/2000-.5)<.03)
})
test('a higher level wins at least 65 percent, whatever the style and seat',()=>{
  for(const style of styles)for(const [low,high] of [['easy','normal'],['normal','hard']]){
    let won=0;const games=36
    for(let i=0;i<games;i++){
      const a=[low,style],b=[high,style],swap=i%2
      const {result}=swap?duel(b,a,i+1,arenas[i%3]):duel(a,b,i+1,arenas[i%3])
      won+=result==='draw'?.5:+((result==='loss')!==!!swap)
    }
    assert.ok(won/games>=.65,style+' '+high+' '+won/games)
  }
})
test('every match ends, and no bot stands stuck for three seconds',()=>{
  for(const level of ['easy','normal','hard'])for(const [i,a] of styles.entries())for(const b of styles.slice(i)){
    for(const arena of arenas){
      const still=[0,0],last=[]
      const c=duel([level,a],[level,b],11+i,arena,18000,c=>c.units.forEach((u,j)=>{
        const {x,z}=u.mover,p=last[j]
        const busy=u.stun||u.down||u.weapon.attack||u.thermal.isOverheated||u.thermal.state==='ShieldGuard'||c.hiddenFor(0,1)
        still[j]=p&&!busy&&Math.hypot(x-p.x,z-p.z)<.05?still[j]+1:0
        last[j]={x,z}
        assert.ok(still[j]<180,level+a+b+arena)
      }))
      assert.ok(c.result,level+' '+a+' '+b+' '+arena)
    }
  }
})
test('a bot learns of a shot only after its reaction time',()=>{
  for(const id of Object.keys(config.levels)){
    const level={...config.levels[id],dodge:1}
    for(const distance of [60,110]){
      const c=new CombatCore(config,{teamSize:1,distance,level:id}),bot=c.bots[1]=new Bot(1,level,config.styles.balanced,1)
      c.bots[1].strike=()=>null
      let born,step
      c.tick({pressed:['fire']})
      for(let i=0;i<120&&step===undefined;i++){
        if(c.shots.length)born??=c.time
        c.tick({})
        if(c.enemy.thermal.state==='ChaffStep')step=c.time
      }
      if(step!==undefined)assert.ok(step-born>=level.reaction,id+' '+(step-born))
      else assert.ok(distance*60/115<level.reaction+4,id+' should have had time at '+distance)
      assert.ok(bot)
    }
  }
})
test('no bot opens fire in the first second',()=>{
  for(const level of Object.keys(config.levels))for(const style of styles)for(let seed=0;seed<5;seed++){
    const c=new CombatCore(config,{teamSize:1,distance:60,level,styles:[,style],seed})
    for(let i=0;i<60;i++){c.tick({});assert.equal(c.shots.length,0)}
  }
})
test('levels never change the unit, and allies stay at normal',()=>{
  const c=new CombatCore(config,{teamSize:2,level:'hard',styles:[,'sniper','rusher','bombard']})
  assert.deepEqual(c.bots.map(b=>b.level.id),['normal','hard','normal','hard'])
  assert.deepEqual(c.units.slice(1).map(u=>u.weapon.id),['railgun','auto_shotgun','micro_missile_pod'])
  for(const level of ['easy','hard'])assert.equal(new CombatCore(config,{teamSize:1,level}).enemy.hp,650)
  assert.throws(()=>new CombatCore(config,{teamSize:1,level:'god'}),RangeError)
  assert.throws(()=>new CombatCore(config,{teamSize:1,styles:[,'x']}),RangeError)
})
test('bots cannot read the buttons of the player',()=>{
  const code=fs.readFileSync(new URL('../dist/v2/combat/bot.js',import.meta.url),'utf8').replace(/\/\/.*$/gm,'')
  assert.doesNotMatch(code,/\.buffer\b|inputs|commands/)
})
test('the easy bot strikes once, the others finish the chain',()=>{
  const best=level=>{let top=0;for(let seed=1;seed<8;seed++)duel([level,'rusher'],[level,'rusher'],seed,null,6000,c=>{for(const e of c.events)if(e.type==='hit')top=Math.max(top,e.stage)});return top}
  assert.equal(best('easy'),1);assert.equal(best('normal'),3);assert.equal(best('hard'),3)
})
test('2v2 ends in every arena and level',()=>{
  for(const level of Object.keys(config.levels))for(const arena of arenas){
    const c=new CombatCore(config,{teamSize:2,distance:60,arena,level,seed:3,styles:[,'sniper','rusher','bombard']})
    while(!c.result&&c.time<18000)c.tick(practiceCommand(c,0))
    assert.ok(c.result,level+arena)
  }
})
test('bot tables that contradict themselves are refused',()=>{
  const bad=(change,pattern)=>{const e=JSON.parse(read('runtime_ext'));change(e.bots);assert.throws(()=>createConfig(read('combat_balance'),JSON.stringify(e)),x=>x instanceof ConfigError&&pattern.test(x.message))}
  bad(b=>{b.levels[2].reaction_sec=.5},/reaction_sec/)
  bad(b=>{b.levels[0].dodge=1.2},/dodge/)
  bad(b=>{b.styles[0].near_m=20},/near_m/)
  bad(b=>{b.styles[0].weapon='pile_bunker_blade'},/weapon/)
  bad(b=>{delete b.styles[0].pace.hard},/pace/)
  // 쉬울수록 더 자주 쏘지 않는다.
  for(const s of Object.values(config.styles)){
    const wait=Object.values(config.levels).map(l=>l.fire_gap_mult*s.pace[l.id])
    assert.ok(wait[0]>wait[1]&&wait[1]>wait[2],s.id+' '+wait)
  }
})
