import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from '../dist/t.js'
import {Buzz,Hold,Shake,impact,loadSettings,react,saveSettings} from '../dist/v2/duel/feel.js'
import {Sound,limit,place,repeat,sounds} from '../dist/v2/duel/sound.js'
import {FixedClock} from '../dist/v2/duel/clock.js'
import {Puppet,baseRobot,botRobot} from '../dist/v2/duel/puppet.js'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'

const read=name=>fs.readFileSync(new URL('../data/'+name,import.meta.url),'utf8')
const config=createConfig(read('ironframe_combat_balance.json'),read('ironframe_runtime_ext.json'))
const types=(c,type)=>c.events.filter(e=>e.type===type)
function run(c,n,player=()=>({}),foe=()=>({})){const out=[];for(let i=0;i<n;i++){c.tick(player(i),foe(i));out.push(...c.events)}return out}
const fight=i=>({pressed:i%11===0?['melee']:i%17===5?['fire']:i%140===60?['step']:i%300===100?['boost']:[],boost:i%300>=100&&i%300<120,x:Math.sin(i/90),z:-1})

test('a three strike chain reports each contact once and then the fall',()=>{
  const c=new CombatCore(config,{distance:6}),log=run(c,90,i=>({pressed:i%4===0?['melee']:[]}))
  const hits=log.filter(e=>e.type==='hit')
  assert.deepEqual(hits.map(e=>e.stage),[1,2,3])
  for(const e of hits){assert.equal(e.slot,1);assert.equal(e.by,0);assert.ok(Number.isFinite(e.x))}
  assert.deepEqual(log.filter(e=>['stun','down'].includes(e.type)).map(e=>e.type),['stun','stun','down'])
})
test('every gun reports its shots and its hits, and a volley counts once',()=>{
  for(const [weapon,shots] of [['standard_rifle',1],['auto_shotgun',1],['railgun',1],['micro_missile_pod',4]]){
    const c=new CombatCore(config,{distance:weapon==='auto_shotgun'?12:60,weapon}),log=run(c,200,i=>({pressed:i?[]:['fire']}))
    assert.equal(log.filter(e=>e.type==='fire'&&e.weapon===weapon).length,shots,weapon)
    const hits=log.filter(e=>e.type==='hit'),hurt=650-c.enemy.hp
    assert.ok(hits.length>=1&&hits.length<=shots&&hurt>0,weapon+' '+hits.length)
  }
})
test('guarding, overheating, landing, boosting and dying are all reported',()=>{
  const g=new CombatCore(config,{distance:60}),blocked=run(g,90,i=>({pressed:i===12?['fire']:[]}),()=>({guard:true}))
  assert.equal(blocked.filter(e=>e.type==='guard'&&e.slot===1&&e.by===0).length,1)
  assert.equal(blocked.filter(e=>e.type==='hit').length,0)
  const a=new CombatCore(config,{distance:60}),air=run(a,400,i=>({pressed:i?[]:['boost'],boost:i<30}))
  assert.deepEqual(air.filter(e=>e.slot===0).map(e=>e.type),['boost','land'])
  const h=new CombatCore(config,{distance:60});h.thermal.addHeat(79,'action')
  const hot=run(h,200,i=>({pressed:i?[]:['boost'],boost:true,x:1}))
  assert.deepEqual(hot.filter(e=>['redline','overheat'].includes(e.type)).map(e=>e.type),['redline','overheat'])
  const d=new CombatCore(config,{distance:60,teamSize:1});d.enemy.hp=1;const spot=d.enemy.mover.z
  const dead=run(d,60,i=>({pressed:i?[]:['fire']})).filter(e=>e.type==='dead')
  assert.equal(dead.length,1);assert.equal(dead[0].by,0);assert.equal(dead[0].z,spot)
})
test('protected targets and finished matches report no hits',()=>{
  const c=new CombatCore(config,{distance:6});c.enemy.shield=500
  assert.equal(run(c,60,i=>({pressed:i?[]:['melee']})).filter(e=>e.type==='hit').length,0)
  c.result='win';c.tick();assert.deepEqual(c.events,[])
})
test('the table of effects matches the spec',()=>{
  const row=(type,more)=>{const {hold,shake,buzz}=impact({type,...more});return [hold,shake,buzz]}
  assert.deepEqual(row('hit',{weapon:'standard_rifle',stage:0}),[2,.06,15])
  assert.deepEqual(row('hit',{weapon:'auto_shotgun',stage:0}),[2,.06,15])
  assert.deepEqual(row('hit',{weapon:'micro_missile_pod',stage:0}),[1,.06,10])
  assert.deepEqual(row('hit',{weapon:'railgun',stage:0}),[6,.3,40])
  for(const stage of [1,2])assert.deepEqual(row('hit',{stage}),[3,.14,20])
  assert.deepEqual(row('hit',{stage:3}),[7,.3,45])
  assert.deepEqual(row('guard',{stage:3}),[2,.06,15])
  assert.deepEqual(row('dead'),[12,.3,80])
})
test('only my own blows shake the screen, and only pain or my strikes buzz',()=>{
  const hit=(slot,by,stage=0)=>react([{type:'hit',slot,by,stage,weapon:'standard_rifle',tick:1}])
  assert.equal(hit(3,2).shake,0);assert.equal(hit(3,2).buzz,0);assert.equal(hit(3,2).holds.size,2)
  assert.equal(hit(1,0).shake,.06);assert.equal(hit(1,0).buzz,0,'my bullets do not buzz')
  assert.equal(hit(1,0,1).buzz,20);assert.equal(hit(0,1).buzz,15)
  const both=react([{type:'hit',slot:1,by:0,stage:3,tick:1},{type:'dead',slot:1,by:0,stage:3,tick:1}])
  assert.equal(both.holds.get(0),12);assert.equal(both.buzz,80);assert.equal(both.shake,.3)
  assert.equal(react([{type:'overheat',slot:1,tick:1}]).sounds.length,0)
  assert.equal(react([{type:'overheat',slot:0,tick:1}]).sounds[0].name,'overheat')
  assert.deepEqual(react([]).sounds,[])
})
test('frames that run one or six ticks see the same events exactly once',()=>{
  const play=fps=>{
    const c=new CombatCore(config,{distance:30,teamSize:2}),seen=[]
    let pending=[]
    const clock=new FixedClock(()=>{c.tick(fight(c.time));pending.push(...c.events)})
    for(let i=0;i<=fps*20;i++){clock.advance(1000+i*1000/fps);seen.push(...pending);pending=[]}
    return [seen,c.snapshot()]
  }
  const [slow,a]=play(10),[fast,b]=play(120)
  assert.ok(a.tick>600)
  assert.ok(slow.length>40)
  assert.deepEqual(slow,fast);assert.deepEqual(a,b)
  const keys=slow.filter(e=>e.type==='hit').map(e=>[e.tick,e.slot,e.by,e.weapon,e.stage].join())
  assert.equal(new Set(keys).size,keys.length)
})
test('the fight is the same with every effect on or off',()=>{
  const play=on=>{
    const c=new CombatCore(config,{distance:30,teamSize:1}),scene=new T.Scene(),out=[]
    const puppets=on?[new Puppet(scene,baseRobot(),false),new Puppet(scene,botRobot(),true)]:null,shake=new Shake()
    for(let i=0;i<1500;i++){
      c.tick(fight(i))
      const s=c.snapshot()
      if(on){
        const todo=react(c.events)
        for(const [slot,n] of todo.holds)puppets[slot].hold.add(n)
        shake.hit(todo.shake);shake.move(1/60)
        puppets[0].update(s.unit,0,s.range,1/60);puppets[1].update(s.enemy,0,s.range,1/60)
      }
      out.push(JSON.stringify(s))
    }
    return out
  }
  assert.deepEqual(play(true),play(false))
})
test('the shake stays within its size and stops in fourteen ticks',()=>{
  for(const size of [.06,.14,.3])for(const dt of [1/120,1/60,1/15]){
    const s=new Shake();s.hit(size)
    let most=0
    for(let t=0;t<14/60-1e-9;t+=dt){const {x,y}=s.move(dt);most=Math.max(most,Math.hypot(x,y))}
    assert.ok(most<=size+1e-9&&most>size*.5,size+' '+most)
    const {x,y}=s.move(dt);assert.equal(Math.hypot(x,y),0)
  }
  const s=new Shake();s.hit(.3);s.hit(.06);assert.equal(s.size,.3)
})
test('a strike freezes on contact while the robot keeps moving, then catches up',()=>{
  const p=new Puppet(new T.Scene(),botRobot(),false)
  const at=(age,x=0)=>({hp:1,slot:0,x,y:0,z:0,yaw:0,warp:0,stun:0,state:'WalkIdle',melee:true,attack:{melee:true,stage:1,age,travel:21,windup:6,recovery:18}})
  const hand=()=>p.actor.mounts.get('handR').matrix.elements.slice(12,15)
  for(let i=0;i<=21;i++){if(i===21)p.hold.add(3);p.update(at(i),0,2,1/60)}
  const contact=hand()
  for(let i=22;i<=24;i++){
    p.update(at(i,(i-21)*.3),0,2,1/60)
    assert.deepEqual(hand(),contact);assert.ok(Math.abs(p.hero.position.x-(i-21)*.3)<1e-9)
  }
  p.update(at(25,1.2),0,2,1/60)
  const gap=Math.hypot(...hand().map((v,i)=>v-contact[i]))
  assert.ok(gap>0&&gap<p.actor.rig.height*.12,'no jump after the freeze '+gap)
  for(let i=26;i<36;i++)p.update(at(i,1.2),0,2,1/60)
  assert.equal(p.hold.lag,0)
})
test('a freeze takes the longer time, ends with a respawn and drops its lag on a new strike',()=>{
  const h=new Hold();h.add(6);h.add(2);assert.equal(h.ticks,6)
  assert.equal(h.step(1/60),false);let n=0;while(h.step(1/60))n++;assert.equal(n,6)
  h.lag=5;h.delay({stage:1,age:9});h.lag=5
  assert.equal(h.delay({stage:1,age:10}).age,5);assert.equal(h.delay({stage:2,age:0}).age,0);assert.equal(h.lag,0)
  const p=new Puppet(new T.Scene(),baseRobot(),false),u={hp:1,slot:0,x:0,y:0,z:0,yaw:0,warp:0,stun:0,state:'WalkIdle',attack:null}
  p.update(u,0,9,1/60);p.hold.add(12);p.update(u,0,9,1/60);p.update({...u,warp:1,x:60},0,9,1/60)
  assert.equal(p.hold.ticks,0)
})
test('a short buzz never cuts a longer one and missing support is fine',()=>{
  let now=0;const log=[],b=new Buzz({vibrate:ms=>log.push(ms)},()=>now)
  b.play(80);now=20;b.play(15);now=70;b.play(15);b.stop();b.stop()
  assert.deepEqual(log,[80,15,0])
  new Buzz({},()=>0).play(20);new Buzz(undefined,()=>0).stop()
})

// 소리 장치 대신 켜지고 꺼진 횟수만 센다.
function fake(){
  const param=()=>({value:0,setValueAtTime(v){assert.ok(v>0)},exponentialRampToValueAtTime(v){assert.ok(v>0)}})
  const node=()=>({gain:param(),pan:param(),frequency:param(),connect(){},disconnect(){},start(){c.started++},stop(t){if(t===undefined)c.cut++}})
  const c={currentTime:0,sampleRate:100,started:0,cut:0,state:'running',suspend(){c.state='suspended';return Promise.resolve()},resume(){c.state='running';return Promise.resolve()},
    createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)})}
  for(const k of ['Gain','DynamicsCompressor','BiquadFilter','BufferSource','Oscillator','StereoPanner'])c['create'+k]=node
  return c
}
test('sound stays off until unlocked, limits voices and repeats, and pauses',()=>{
  const c=fake();let made=0
  const s=new Sound(()=>{made++;return c})
  s.unlock();assert.equal(made,0,'muted sound never opens the device');assert.equal(s.play('hit',0),false)
  s.setVolume(.6);assert.equal(s.play('hit',0),false);s.unlock();s.unlock();assert.equal(made,1)
  assert.equal(s.play('hit',10),true);assert.equal(s.play('hit',10+repeat-1),false);assert.equal(s.play('hit',10+repeat),true)
  for(let i=0;i<40;i++)s.play('guard',100+i*repeat)
  assert.equal(s.voices.length,limit)
  assert.equal(s.play('kill',500),true);assert.equal(s.voices.length,limit);assert.ok(c.cut>0,'an important sound takes the oldest place')
  s.pause();assert.equal(c.state,'suspended');s.resume();assert.equal(c.state,'running')
  c.currentTime=9;assert.equal(s.play('hit',900),true);assert.equal(s.voices.length,1)
  s.reset();assert.equal(s.play('hit',0),true,'a rematch starts its ticks again')
  s.setVolume(0);assert.equal(s.play('kill',999),false)
  const broken=new Sound(()=>{throw Error('없음')}),{warn}=console;console.warn=()=>{};broken.setVolume(1);broken.unlock();console.warn=warn
  assert.equal(broken.play('hit',0),false)
})
test('every event that should be heard has a sound',()=>{
  const all=[...['standard_rifle','auto_shotgun','railgun','micro_missile_pod'].flatMap(weapon=>[{type:'fire',weapon},{type:'hit',weapon,stage:0}]),
    {type:'hit',stage:1},{type:'hit',stage:3},...['guard','dead','down','boost','step','land','redline','overheat'].map(type=>({type}))]
  for(const e of all){const [s]=react([{...e,slot:0,tick:1}]).sounds;assert.ok(sounds[s?.name],JSON.stringify(e))}
  assert.equal(react([{type:'stun',slot:0}]).sounds.length,0)
  for(const k of ['win','loss','draw'])assert.ok(sounds[k])
})
test('distance makes a sound quieter and its side moves it left or right',()=>{
  const state={unit:{x:0,y:0,z:0},enemy:{x:0,y:0,z:-50}},at=(x,z,slot=1)=>place(state,{slot,x,y:0,z})
  assert.deepEqual(at(0,0,0),{gain:1,pan:0})
  assert.ok(at(0,-10).gain>at(0,-100).gain);assert.equal(at(0,-100).pan,0)
  assert.ok(at(40,-5).pan>.5&&at(-40,-5).pan<-.5)
  const back={unit:{x:0,y:0,z:0},enemy:{x:0,y:0,z:50}}
  assert.ok(place(back,{slot:1,x:40,y:0,z:5}).pan<-.5,'turning around swaps the sides')
})
test('settings survive a reload, and a broken store falls back to defaults',()=>{
  const box={};const store=()=>({getItem:k=>box[k]??null,setItem:(k,v)=>{box[k]=v}})
  assert.deepEqual(loadSettings(store),{volume:.6,buzz:true,shake:true})
  saveSettings({volume:0,buzz:false,shake:false},store)
  assert.deepEqual(loadSettings(store),{volume:0,buzz:false,shake:false})
  for(const bad of ['{','null','{"volume":9,"buzz":"x"}'])assert.deepEqual(loadSettings(()=>({getItem:()=>bad})),{volume:.6,buzz:true,shake:true})
  const closed=()=>{throw Error('막힘')};saveSettings({},closed);assert.equal(loadSettings(closed).volume,.6)
})
