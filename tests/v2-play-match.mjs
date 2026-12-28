import test from 'node:test'
import assert from 'node:assert/strict'
import {Match,goal,attacks} from '../dist/v2/play/match.js'
import {modes} from '../dist/v2/rig-trial/motion.js'

const match=()=>new Match({stride:.32},()=>.5)

test('walking advances the stride from distance and stays inside the arena',()=>{
  const game=match()
  assert.equal(game.pose().mode,'idle')
  game.request('slash')
  for(let i=0;i<6;i++)game.step(.1,{z:-1})
  assert.equal(game.pose().mode,'walk')
  assert.ok(game.player.z<-1)
  assert.ok(Math.abs(game.walk-(-game.player.z/game.stride)%1)<1e-8)
  game.player.z=-21.99
  game.step(.1,{z:-1})
  assert.ok(Math.abs(Math.hypot(game.player.x,game.player.z)-22)<1e-8)
})

test('a tap hits once on extension even when a frame spans the contact time',()=>{
  for(const kind of ['punch','kick']){
    const game=match(),foe=game.closest().target
    Object.assign(foe,{x:0,z:-3.4})
    game.request(kind)
    const events=[]
    for(let i=0;i<9;i++){
      const frame=game.step(.1)
      if(frame.length){
        assert.equal(game.pose().mode,kind)
        assert.ok(game.pose().t>=modes[kind].peak)
        events.push(...frame)
      }
    }
    assert.deepEqual(events.map(e=>e.type),[kind==='kick'?'kill':'strike'])
    assert.equal(foe.hp,3-attacks[kind].damage)
    assert.equal(game.kills,kind==='kick'?1:0)
    assert.equal(game.pose().mode,'idle')
  }
})

test('melee cannot hit beyond reach or behind the pilot',()=>{
  const game=match(),[front,rear,far]=game.foes
  Object.assign(front,{x:0,z:-3})
  Object.assign(rear,{x:0,z:3})
  Object.assign(far,{x:0,z:-attacks.kick.reach-1})
  game.impact('kick')
  assert.equal(front.hp,0)
  assert.equal(rear.hp,3)
  assert.equal(far.hp,3)
  game.impact('punch')
  assert.equal(game.events.at(-1).type,'miss')
})

test('piloting to each target wins at both 30 and 60 Hz, inactivity loses',()=>{
  for(const hz of [30,60])for(const pilot of [true,false]){
    const game=match()
    let kills=0
    for(let frame=0;frame<hz*40&&!game.result;frame++){
      const {target,d}=game.closest()
      const input={}
      if(pilot){
        if(d<4.3)input.attack='kick'
        else{input.x=target.x-game.player.x;input.z=target.z-game.player.z}
      }
      for(const e of game.step(1/hz,input))if(e.type==='kill')kills++
      assert.ok(game.foes.length<=3 && game.foes.length+game.kills<=goal)
    }
    assert.equal(game.result,pilot?'won':'lost')
    assert.equal(game.hp>0,pilot)
    assert.equal(game.kills,pilot?goal:0)
    assert.equal(game.kills,kills)
    const end=game.time
    game.request('kick')
    assert.deepEqual(game.step(.1,{x:1}),[])
    assert.equal(game.time,end)
  }
})

test('holding attack between opponents still lets the stick move the pilot into range',()=>{
  const game=match()
  const foe=game.foes[0]
  Object.assign(foe,{x:0,z:-10})
  game.request('kick')
  for(let i=0;i<10;i++)game.step(.1,{z:-1,attack:'kick'})
  assert.ok(game.player.z<-.8)
  assert.equal(game.pose().mode,'walk')
  for(let i=0;i<10;i++)game.step(.1,{z:-1,attack:'kick'})
  assert.equal(game.kills,1)
})

test('idle feet do not chase drones and attacks arrest incoming travel',()=>{
  const game=match(),yaw=game.motor.yaw
  for(let i=0;i<6;i++)game.step(.1)
  assert.equal(game.motor.yaw,yaw)
  for(let i=0;i<3;i++)game.step(.1,{z:-1})
  assert.ok(game.motor.vz<0)
  Object.assign(game.foes[0],{x:0,z:game.player.z-3.6})
  const planted={...game.player}
  game.request('kick')
  for(let i=0;i<6;i++)game.step(.1,{x:1})
  assert.deepEqual(game.player,planted)
})
