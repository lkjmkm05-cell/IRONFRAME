import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'
import {Supply} from '../dist/v2/combat/supply.js'
import {interpolate} from '../dist/v2/duel/clock.js'

const read=name=>fs.readFileSync(new URL('../data/ironframe_'+name+'.json',import.meta.url),'utf8')
const balance=read('combat_balance'),ext=read('runtime_ext')
const config=createConfig(balance,ext)
const L='light_high_mobility',M='medium_standard',H='heavy_firepower',E='stripped_emergency'
const match=(options={})=>new CombatCore(config,{distance:60,teamSize:1,...options})
const frames=[L,M,H]
const cost={[L]:35,[M]:45,[H]:55}
for(const [frame,hp,remaining] of [[L,234,[65,30,-5]],[M,292,[55,10,-35]],[H,369,[45,-10]]]){
  test('Test 8: original cost, emergency HP and final defeat '+frame,()=>{
    const c=match({frame})
    for(const [i,value] of remaining.entries()){
      c.player.hp=0
      c.tick({},{})
      assert.equal(c.supply.remaining[0],value)
      assert.equal(c.snapshot().supply[0],Math.max(0,value))
      if(value<=0){
        assert.equal(c.result,'loss')
        assert.equal(c.player.hp,0)
      }else{
        assert.equal(c.result,null)
        assert.equal(c.thermal.frameId,value<cost[frame]?E:frame)
        assert.equal(c.player.hp,value<cost[frame]?hp:config.frames[frame].max_hp)
        assert.equal(c.mover.warp,i+1)
      }
    }
    const final=c.snapshot()
    c.tick({pressed:['fire']})
    assert.deepEqual(c.snapshot(),final)
  })
}

test('2v2 all 81 ordered lineups, both sides share supply and settle a tick together',()=>{
  for(const a of frames)for(const b of frames)for(const c of frames)for(const d of frames){
    const roster=[a,b,c,d]
    for(const dead of [[0,2],[1,3],[0,1,2,3],[0,1],[2,3]]){
      const pool=new Supply(config,roster)
      const left=[100,100]
      for(const i of dead)left[i%2]-=cost[roster[i]]
      const result=pool.settle(dead)
      assert.deepEqual(pool.remaining,left)
      assert.equal(result,left[0]<=0?left[1]<=0?'draw':'loss':left[1]<=0?'win':null)
      if(!result)for(const i of dead)
        assert.equal(pool.spawn(config,i).frame,left[i%2]<cost[roster[i]]?E:roster[i])
    }
  }
})

test('equal supply deploys full frame, live teammate cannot prevent defeat',()=>{
  const c=match({teamSize:2,frame:M,allyFrame:H})
  c.player.hp=0
  c.tick({},{})
  assert.equal(c.supply.remaining[0],55)
  assert.equal(c.supply.spawn(config,2).frame,H)
  c.units[2].hp=0
  c.tick({},{})
  assert.equal(c.result,'loss')
  assert.ok(c.player.hp>0)
  assert.equal(c.units[2].hp,0)
})

test('same tick lethal rounds end in draw without a final respawn',()=>{
  const c=match({frame:H,enemyFrame:H})
  c.enemy.hp=c.player.hp=0
  c.tick({},{})
  for(let i=0;i<120;i++)c.tick({},{})
  c.enemy.hp=c.player.hp=75
  const fire={pressed:['fire']}
  c.tick(fire,fire)
  for(let i=0;i<60;i++)c.tick({},{})
  assert.equal(c.result,'draw')
  assert.deepEqual(c.snapshot().supply,[0,0])
  assert.equal(c.enemy.hp+c.player.hp,0)
})

test('respawn clears motion, queued commands, incoming shots and interpolation',()=>{
  const c=match()
  c.tick({pressed:['fire']},{x:1,boost:true,pressed:['boost']})
  for(let i=0;i<6;i++)c.tick({},{x:1,boost:true})
  assert.equal(c.shots.length,1)
  const prev=c.snapshot()
  c.enemy.hp=0
  c.tick({},{})
  const next=c.snapshot()
  assert.equal(next.enemy.heat,0)
  assert.equal(next.enemy.shield,120)
  assert.equal(c.shots.length,0)
  assert.equal(interpolate(prev,next,.5).enemy.x,0)
  assert.equal(c.enemy.stun,0)
})

test('exactly 120 protected ticks reject all damage, stagger and hit heat',()=>{
  const c=match()
  c.enemy.hp=0
  c.tick({},{})
  const hit={damage:1,stagger:5,w:config.weapons.standard_rifle}
  for(let i=0;i<121;i++){
    c.enemy.thermal.heat=90
    c.enemy.hits.push(hit)
    c.tick({},{})
    assert.equal(c.enemy.hp,i<120?650:649)
    assert.equal(c.enemy.stagger,i<120?0:5)
    assert.ok(i<120?c.enemy.thermal.heat<=90:c.enemy.thermal.heat>95)
  }
})

test('a hot reload changes HP at the next spawn only',()=>{
  const c=match()
  const e=JSON.parse(ext)
  e.frames.find(f=>f.id===M).max_hp=700
  c.useConfig(createConfig(balance,JSON.stringify(e)))
  c.tick({},{})
  assert.equal(c.player.hp,650)
  c.player.hp=0
  c.tick({},{})
  assert.equal(c.player.hp,700)
})

for(const teamSize of [1,2])test(teamSize+'v'+teamSize+' practice bots finish a match deterministically',()=>{
  function play(){
    const c=match({teamSize,distance:190})
    while(!c.result&&c.time<10800)c.tick()
    assert.ok(c.result)
    assert.equal(c.units.length,2*teamSize)
    assert.ok(c.snapshot().supply.includes(0))
    return c.snapshot()
  }
  assert.deepEqual(play(),play())
})

for(const teamSize of [1,2])test(teamSize+'v'+teamSize+' player fire can win through ordinary combat',()=>{
  const c=match({teamSize})
  while(!c.result&&c.time<6000)c.tick(c.time%27===0?{pressed:['fire']}:{})
  assert.equal(c.result,'win')
  assert.equal(c.snapshot().supply[1],0)
})
test('2v2 selects a closer rival without transferring an existing shot',()=>{
  const c=match({teamSize:2})
  c.units[3].mover.x=c.player.mover.x
  c.units[3].mover.z=c.player.mover.z-10
  c.tick({},{})
  assert.equal(c.enemy.slot,3)
  c.tick({pressed:['fire']},{})
  for(let i=0;i<3;i++)c.tick({},{})
  assert.equal(c.shots[0].target,3)
  c.units[3].hp=0
  c.tick({},{})
  assert.equal(c.enemy.slot,1)
  assert.ok(!c.shots.some(b=>b.target===3))
  assert.equal(c.units[3].shield,120)
})

test('target practice remains single-life and emergency cannot be selected in supply mode',()=>{
  const c=new CombatCore(config,{distance:60})
  c.enemy.hp=0
  c.tick()
  assert.equal(c.enemy.hp,0)
  assert.throws(()=>match({frame:E}),RangeError)
})
