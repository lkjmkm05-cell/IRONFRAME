import {readFileSync} from 'node:fs'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'
const read=id=>readFileSync(new URL('../data/ironframe_'+id+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext'))

const games=60
// One player input script for all four guns. Orbit at each existing style's
// preferred range, move around cover, and fire after a normal reaction delay.
function play(c,s){
  const p=c.player,b=c.boss,me=p.mover,t=b.mover,w=p.weapon
  const d=Math.hypot(t.x-me.x,t.z-me.z)||1,x=(t.x-me.x)/d,z=(t.z-me.z)/d
  const toward=c.hiddenFor(0,1)||d>s.far_m?1:d<s.near_m?-1:0
  const side=Math.floor(c.time/330)%2?1:-1
  let dx=toward*x-z*side,dz=toward*z+x*side
  if(Math.abs(me.x)>108)dx-=2*Math.sign(me.x)
  if(Math.abs(me.z)>108)dz-=2*Math.sign(me.z)
  const n=Math.hypot(dx,dz)||1
  const out=c.bots[0].steer(c,me,dx/n,dz/n,Math.min(40,d))
  out.pressed=[]
  if(p.awaken?.full&&p.awaken.wants(p,config.levels.normal))out.pressed.push('awaken')
  if(!c.hiddenFor(0,1)&&d<=config.weapons[s.weapon].unsync_max_range_m&&!w.attack&&w.ammo&&!w.cooldown.fire&&!p.stun&&!p.down&&p.thermal.free){
    if(++c.aimTicks>=config.levels.normal.reaction){
      out.pressed.push('fire')
      c.aimTicks=0
    }
  }else c.aimTicks=0
  return out
}
const arenas=[null,...Object.keys(config.arenas)]
const times=[]
for(const [key,s] of Object.entries(config.styles)){
 let wins=0,sum=0,health=0,stuck=0,timeout=0
 for(let seed=1;seed<=games;seed++){
  const c=new CombatCore(config,{boss:true,styles:[key],weapon:s.weapon,arena:arenas[(seed-1)%3],seed})
  c.aimTicks=0
  let n=0
  while(!c.result&&c.time<21600){
    c.tick(play(c,s))
    const b=c.boss,m=b.mover
    const near=c.towers.some(t=>Math.hypot(m.x-t.x,m.z-t.z)<t.r+b.radius+1)
    n=near&&!b.action&&!b.recovery&&!b.pause&&!b.collapse&&Math.hypot(m.x-b.previous.x,m.z-b.previous.z)<.05&&Math.hypot(m.x-c.mover.x,m.z-c.mover.z)>b.radius+c.player.radius+.1?n+1:0
    stuck=Math.max(stuck,n)
  }
  if(c.result==='win'){wins++;sum+=c.time/60}
  if(!c.result)timeout++
  health+=c.boss.hp
 }
 const seconds=sum/wins
 times.push(seconds)
 console.log(key,wins,seconds,health/games,stuck,timeout)
 if(!wins||stuck>180||timeout)process.exitCode=1
}
const avg=times.reduce((a,b)=>a+b,0)/times.length,ratio=Math.max(...times)/Math.min(...times)
console.log({avg,ratio})
if(avg<90||avg>240||ratio>2)process.exitCode=1
