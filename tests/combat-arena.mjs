import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from '../dist/t.js'
import {ConfigError,createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'
import {blocked,meets,push,startDistances} from '../dist/v2/combat/arena.js'
import {random} from '../dist/v2/combat/bot.js'
import {sightOf} from '../dist/v2/duel/sight.js'
import {Sparks,Towers} from '../dist/v2/duel/scenery.js'

const read=name=>fs.readFileSync(new URL('../data/ironframe_'+name+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext')),arenas=Object.keys(config.arenas)
const gap=(p,towers)=>Math.min(...towers.map(t=>Math.hypot(p.x-t.x,p.z-t.z)-t.r))
// 탑 하나만 사이에 두고 세운다.
function stage({r=5,mine=[0,20],foe=[0,-20],weapon='standard_rifle',teamSize=0}={}){
  const c=new CombatCore(config,{distance:60,weapon,teamSize})
  c.towers=[{x:0,z:0,r}]
  for(const [u,[x,z]] of [[c.player,mine],[c.enemy,foe]])Object.assign(u.mover,{x,z})
  c.look()
  return c
}
const shoot=(c,ticks=240)=>{
  const seen=[];let guided
  c.tick({pressed:['fire']},{});seen.push(...c.events)
  for(let i=0;i<ticks;i++){c.tick({},{});seen.push(...c.events);guided??=c.shots[0]?.guided}
  return {seen,guided}
}
test('no command carries a unit into a tower, in any arena',()=>{
  for(const arena of arenas)for(const seed of [1,2,3,4]){
    const c=new CombatCore(config,{arena,teamSize:2,distance:30,seed}),rnd=random(seed)
    let command={},touched=0
    for(let i=0;i<5000;i++){
      if(i%15===0)command={x:rnd()*2-1,z:rnd()*2-1,boost:rnd()<.7}
      const before=c.units.map(u=>({x:u.mover.x,z:u.mover.z,warp:u.mover.warp}))
      c.tick({...command,pressed:rnd()<.12?[['boost','step','melee','fire'][Math.floor(rnd()*4)]]:[]})
      for(const [j,u] of c.units.entries()){
        const d=gap(u.mover,c.towers)
        assert.ok(d>=1-1e-9,arena+' '+d);touched+=d<1.01
        if(before[j].warp===u.mover.warp)assert.ok(Math.hypot(u.mover.x-before[j].x,u.mover.z-before[j].z)<1.6)
      }
      c.result=null
    }
    assert.ok(touched>0,'some unit leaned on a tower')
  }
})
test('a unit that runs at a tower stops, or slides around it, without cost',()=>{
  const c=stage({mine:[0,9],foe:[0,-60]})
  for(let i=0;i<120;i++)c.tick({z:-1},{})
  assert.ok(Math.abs(c.mover.z-6)<1e-9);assert.equal(c.player.hp,650);assert.equal(c.player.stun,0);assert.equal(c.thermal.heat,0)
  const s=stage({mine:[1,9],foe:[0,-60]})
  for(let i=0;i<240;i++)s.tick({z:-1},{})
  assert.ok(s.mover.z<-6,'slid past')
})
test('every gun is stopped by a tower and hits without it',()=>{
  for(const weapon of ['standard_rifle','auto_shotgun','railgun','micro_missile_pod']){
    const {seen,guided}=shoot(stage({weapon}))
    assert.equal(guided,false,weapon)
    assert.ok(seen.some(e=>e.type==='block'&&e.weapon===weapon&&e.slot===0))
    assert.ok(!seen.some(e=>e.type==='hit'),weapon)
    for(const e of seen.filter(e=>e.type==='block'))assert.ok(Math.abs(Math.hypot(e.x,e.z)-5)<1e-6)
    const open=stage({weapon});open.towers=[];open.look()
    assert.ok(shoot(open).seen.some(e=>e.type==='hit'),weapon)
  }
})
test('a unit in front of a tower is hit, and one behind it is not',()=>{
  for(const weapon of ['railgun','standard_rifle']){
    assert.ok(shoot(stage({weapon,mine:[0,60],foe:[0,6]})).seen.some(e=>e.type==='hit'),weapon)
    assert.ok(!shoot(stage({weapon,mine:[0,60],foe:[0,-6]})).seen.some(e=>e.type==='hit'),weapon)
  }
})
test('a shot already guided keeps its guidance when the target hides',()=>{
  const c=stage({r:5,mine:[-9,45],foe:[-9,-15]})
  c.tick({pressed:['fire']},{});for(let i=0;i<5;i++)c.tick({},{})
  assert.equal(c.shots[0].guided,true)
  c.enemy.mover.x=0;c.enemy.mover.z=-7;c.look()
  assert.ok(c.snapshot().hidden)
  c.tick({},{})
  assert.equal(c.shots[0].guided,true)
  let end=[];for(let i=0;i<60;i++){c.tick({},{});end.push(...c.events.map(e=>e.type))}
  assert.ok(end.includes('block'));assert.ok(!end.includes('hit'))
})
test('a lunge cannot track or strike through a tower',()=>{
  const c=stage({r:3,mine:[0,4],foe:[0,-4]})
  c.tick({pressed:['melee']},{})
  assert.equal(c.player.weapon.attack.track,false)
  for(let i=0;i<90;i++){c.tick({},{});assert.ok(gap(c.mover,c.towers)>=1-1e-9)}
  assert.equal(c.enemy.hp,650)
  const o=stage({r:3,mine:[20,4],foe:[20,-4]})
  o.tick({pressed:['melee']},{});for(let i=0;i<60;i++)o.tick({},{})
  assert.ok(o.enemy.hp<650)
})
test('a target hidden for thirty ticks gives way to one in the open',()=>{
  const c=stage({mine:[0,20],foe:[0,-20],teamSize:2})
  Object.assign(c.units[3].mover,{x:60,z:20});Object.assign(c.units[2].mover,{x:110,z:110})
  const still=[{},{}];c.bots.forEach(b=>{b.command=()=>({})})
  c.look()
  for(let i=0;i<25;i++){c.tick(...still);assert.equal(c.enemy.slot,1)}
  for(let i=0;i<10;i++)c.tick(...still)
  assert.equal(c.enemy.slot,3)
})
test('all four seats see the same ground',()=>{
  for(const id of arenas){
    const {towers}=config.arenas[id],has=(x,z,r)=>towers.some(t=>t.x===x&&t.z===z&&t.r===r)
    for(const {x,z,r} of towers)assert.ok(has(-x+0,z,r)&&has(x,-z+0,r))
    assert.equal(new Set(towers.map(t=>t.x+','+t.z)).size,towers.length)
    for(const d of startDistances)for(const x of [0,18])assert.ok(gap({x,z:d/2},towers)>=5)
  }
  const page=fs.readFileSync(new URL('../dist/v2/duel/index.html',import.meta.url),'utf8')
  const shown=page.match(/<select id="distance"[\s\S]*?<\/select>/)[0].match(/\d+(?=<\/option>)/g).map(Number)
  assert.deepEqual(shown,startDistances,'the page offers the distances that were checked')
})
test('mirrored commands give a mirrored fight',()=>{
  for(const arena of arenas){
    const run=m=>{
      const c=new CombatCore(config,{arena,distance:60}),rnd=random(9),out=[]
      let a={},b={}
      for(let i=0;i<1500;i++){
        if(i%20===0){a={x:m*(rnd()-.5),z:rnd()-.5,boost:rnd()<.5};b={x:m*(rnd()-.5),z:rnd()-.5}}
        const press=rnd()<.1?[['step','boost','fire'][Math.floor(rnd()*3)]]:[]
        c.tick({...a,pressed:press},b)
        out.push([m*c.mover.x,c.mover.z,c.enemy.hp,c.thermal.heat])
      }
      return out
    }
    const a=run(1),b=run(-1)
    a.forEach((row,i)=>row.forEach((v,k)=>assert.ok(Math.abs(v-b[i][k])<1e-6)))
  }
})
test('circle tests agree with fine sampling',()=>{
  const rnd=random(5),t={x:0,z:0,r:4}
  for(let i=0;i<3000;i++){
    const a={x:rnd()*30-15,z:rnd()*30-15},b={x:rnd()*30-15,z:rnd()*30-15}
    let near=Infinity,first=Infinity
    for(let k=0;k<=400;k++){const d=Math.hypot(a.x+(b.x-a.x)*k/400,a.z+(b.z-a.z)*k/400);near=Math.min(near,d);if(d<=4&&first===Infinity)first=k/400}
    if(Math.abs(near-4)<.02)continue
    assert.equal(blocked(a,b,[t]),near<4)
    if(near<4)assert.ok(Math.abs(meets(a,b,[t])-first)<.0051)
  }
  assert.ok(gap(push({x:0,z:0},[t],1),[t])>=1)
})
test('layouts that trap, leave the field or can be climbed are refused',()=>{
  const bad=(change,pattern)=>{const e=JSON.parse(read('runtime_ext'));change(e.arenas[0]);assert.throws(()=>createConfig(read('combat_balance'),JSON.stringify(e)),x=>x instanceof ConfigError&&pattern.test(x.message))}
  bad(a=>{a.tower_height_m=40},/tower_height_m/)
  bad(a=>{a.towers.push({x_m:50,z_m:30,radius_m:3})},/12m/)
  bad(a=>{a.towers=[{x_m:120,z_m:0,radius_m:6}]},/경기장/)
  bad(a=>{a.towers=[{x_m:0,z_m:30,radius_m:3}]},/시작 자리/)
  assert.throws(()=>new CombatCore(config,{arena:'moon'}),RangeError)
})
test('a hidden target is marked as hidden unless it is protected',()=>{
  const w=config.weapons.standard_rifle
  for(const range of [5,60,140,200])assert.equal(sightOf(w,range,{},true),'veil')
  assert.equal(sightOf(w,60,{down:3},true),'safe')
})
test('only a tower between the camera and my robot turns clear',()=>{
  const t=new Towers({height:42,towers:[{x:0,z:0,r:5},{x:0,z:40,r:5}]}),see=(eye,me)=>{t.reveal(new T.Vector3(...eye),me);return t.meshes.map(m=>m.material===t.clear)}
  assert.deepEqual(see([0,10,23],{x:0,z:6}),[false,false],'touching the tower ahead keeps it solid')
  assert.deepEqual(see([0,10,11],{x:0,z:-6}),[true,false])
  assert.deepEqual(see([0,10,2],{x:0,z:-15}),[true,false],'the camera may be inside')
  t.dispose()
  const s=new Sparks(new T.Scene());for(let i=0;i<60;i++)s.add({x:0,y:0,z:0})
  assert.equal(s.pool.length,24);s.tick(1);assert.ok(s.pool.every(p=>!p.mesh.visible))
})
