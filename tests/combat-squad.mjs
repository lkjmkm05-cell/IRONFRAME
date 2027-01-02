import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from '../dist/t.js'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'
import {Supply,forecast} from '../dist/v2/combat/supply.js'
import {practiceCommand} from '../dist/v2/combat/bot.js'
import {Crew,lineup,loadSquad,marks,outlook,saveSquad} from '../dist/v2/duel/squad.js'
import {Puppet,baseRobot} from '../dist/v2/duel/puppet.js'

const read=name=>fs.readFileSync(new URL('../data/ironframe_'+name+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext'))
const L='light_high_mobility',M='medium_standard',H='heavy_firepower',E='stripped_emergency',frames=[L,M,H]
const guns=['railgun','auto_shotgun','micro_missile_pod']
const squad=(a,b)=>[{frame:a,weapon:guns[0]},{frame:b,weapon:guns[1]},{weapon:guns[2]}]
const match=(options={})=>new CombatCore(config,{distance:60,teamSize:1,...options})

// 설계서 15.1의 표. 음수는 응급 기체다.
const table=[[L,L,[520,520,-234]],[L,M,[520,650,-234]],[M,L,[650,520,-234]],[L,H,[520,820,-234]],[H,L,[820,520,-234]],
  [M,M,[650,650,-292]],[M,H,[650,820]],[H,M,[820,650]],[H,H,[820,-369]]]
test('every first and second robot gives the lives in the design table',()=>{
  for(const [a,b,want] of table){
    const c=match({lineup:squad(a,b)}),got=[]
    while(!c.result){
      const u=c.player
      assert.equal(u.sortie,got.length)
      assert.equal(u.weapon.id,guns[got.length])
      assert.equal(u.weapon.ammo,config.weapons[u.weapon.id].magazine)
      assert.equal(c.snapshot().unit.sortie,got.length)
      got.push(u.thermal.frameId===E?-u.hp:u.hp)
      if(u.thermal.frameId!==E)assert.equal(u.thermal.frameId,[a,b][got.length-1])
      u.hp=0
      c.tick({},{})
    }
    assert.equal(c.result,'loss')
    assert.deepEqual(got,want,a+' '+b)
    assert.deepEqual(forecast(config,[a,b]).map(x=>x.emergency?-x.hp:x.hp),want)
  }
})
test('a reserve is an emergency robot in every 2v2 order of losses',()=>{
  let seen=0
  for(const a of frames)for(const b of frames)for(const c of frames)for(const d of frames){
    const lines=[[a,b],M,[c,d],M]
    const go=order=>{
      const s=new Supply(config,lines)
      for(const [n,i] of order.entries())if(s.settle([i]))return
      const last=order.at(-1)
      if(order.filter(i=>i===last).length===2){
        seen++
        assert.equal(s.spawn(config,last).frame,E)
      }
      go([...order,0]);go([...order,2])
    }
    go([0]);go([2])
  }
  assert.ok(seen>50)
})
test('the same robot in every seat plays exactly like the match without a lineup',()=>{
  for(const teamSize of [1,2])for(const frame of frames){
    const run=lineup=>{
      const c=match({teamSize,frame,lineup}),out=[]
      while(!c.result&&c.time<18000){c.tick(practiceCommand(c,0));out.push(JSON.stringify(c.snapshot()))}
      assert.ok(c.result)
      return out
    }
    const seat={frame,weapon:'standard_rifle'}
    assert.deepEqual(run([seat,seat,{weapon:'standard_rifle'}]),run())
  }
})
test('an ally and an opponent keep their own frame and order',()=>{
  const c=match({teamSize:2,lineup:squad(L,M),allyFrame:L,enemyFrame:L})
  c.units[2].hp=0;c.tick({},{})
  assert.equal(c.units[2].thermal.frameId,L);assert.equal(c.player.sortie,0)
  c.player.hp=0;c.tick({},{})
  assert.equal(c.player.thermal.frameId,E,'30 percent cannot pay for the second robot')
  assert.equal(c.player.hp,292);assert.equal(c.player.weapon.id,'auto_shotgun')
  assert.equal(c.enemy.sortie,0)
})
test('bad lineups are refused and practice uses only the first robot',()=>{
  assert.throws(()=>match({lineup:squad(L,M).slice(0,2)}),RangeError)
  assert.throws(()=>match({lineup:squad(L,E)}),RangeError)
})

const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}
const cards=[{id:30,made:30,used:90},{id:20,made:20,used:80},{id:10,made:10,used:10}]
const load=(s,asked,list=cards)=>loadSquad(list,asked,frames,Object.keys(config.weapons),s)
test('seats marked as the first robot copy its frame and weapon',()=>{
  const first={robot:'7',frame:H,weapon:'railgun'}
  assert.deepEqual(lineup([first,{robot:'same',frame:L,weapon:'auto_shotgun'},{robot:'',weapon:'auto_shotgun'}]),
    [first,first,{robot:'',weapon:'auto_shotgun'}])
})
test('a squad is stored, and deleted or unknown choices fall back',()=>{
  const s=store()
  assert.deepEqual(load(s).map(x=>x.robot),['30','same','same'])
  assert.deepEqual(load(s,null,[]).map(x=>x.robot),['','same','same'])
  saveSquad([{robot:'20',frame:H,weapon:'railgun'},{robot:'10',frame:L,weapon:'auto_shotgun'},{robot:'',weapon:'railgun'}],s,50)
  assert.deepEqual(load(s),[{robot:'20',frame:H,weapon:'railgun'},{robot:'10',frame:L,weapon:'auto_shotgun'},{robot:'',frame:M,weapon:'railgun'}])
  assert.equal(load(s,'10')[0].robot,'10','entering from the robot list')
  assert.equal(load(s,'99')[0].robot,'20')
  assert.deepEqual(load(s,null,[cards[0]]).map(x=>x.robot),['30','same',''])
  assert.equal(load(s,null,[{id:60,made:60,used:95},...cards])[0].robot,'60','a robot made since then')
  for(const bad of ['{','null','{"squad":5}','{"squad":[null,{"robot":3,"frame":"x","weapon":"pile_bunker_blade2"}]}']){
    s.setItem('ironframe-duel-squad',bad)
    assert.deepEqual(load(s).map(x=>x.robot),['30','same','same'],bad)
  }
  assert.doesNotThrow(()=>loadSquad(cards,null,frames,[],{getItem(){throw Error()}}))
})
test('the forecast and the marks say when the reserve never comes',()=>{
  const line=(a,b)=>squad(a,b)
  assert.match(outlook(config,line(M,H),1).text,/예비 로봇은 나오지 않습니다/)
  assert.equal(outlook(config,line(M,H),1).count,2)
  assert.equal(outlook(config,line(L,M),1).text,'HP 1번 520 → 2번 650 → 예비 응급 234')
  assert.match(outlook(config,line(L,M),2).text,/아군/)
  assert.deepEqual([0,1,2].map(i=>marks(i,3)),['■ □ △','× ■ △','× × ▲'])
  assert.equal(marks(0,2),'■ □')
})
test('robots load once each, and a failure keeps the crew that was ready',async()=>{
  const log=[],crew=new Crew(async id=>{log.push(id);if(id==='bad')throw Error('broken');return {id}},r=>log.push('-'+r.id))
  const a=await crew.gather(['a','b','a']);crew.settle(a)
  assert.deepEqual(log,['a','b']);assert.equal(a.robots[0],a.robots[2])
  log.length=0
  await assert.rejects(crew.gather(['a','c','bad']),e=>e.seat===2)
  assert.deepEqual(log,['c','bad','-c']);assert.deepEqual([...crew.ready.keys()],['a','b'])
  log.length=0
  crew.settle(await crew.gather(['a','c','c']))
  assert.deepEqual(log,['c','-b']);assert.deepEqual([...crew.ready.keys()],['a','c'])
})
test('a robot that was hit before leaving returns in its own colours',()=>{
  const a=baseRobot(),b=baseRobot(),p=new Puppet(new T.Scene(),a,false)
  const colours=()=>{const out=[];a.body.traverse(m=>{if(m.isMesh&&m.material.color)out.push(m.material.color.getHex())});return out}
  const before=colours()
  const u={...match().snapshot().unit,flash:5}
  p.update(u,0,20,1/60)
  assert.notDeepEqual(colours(),before)
  assert.equal(p.use(b),a)
  assert.deepEqual(colours(),before)
  assert.equal(a.body.parent,null)
  p.use(a);p.update({...u,flash:0},0,20,1/60)
  assert.deepEqual(colours(),before)
})
