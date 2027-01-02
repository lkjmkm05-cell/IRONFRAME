import {readFileSync} from 'node:fs'
import {availableParallelism} from 'node:os'
import {isMainThread,parentPort,Worker,workerData} from 'node:worker_threads'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'
import {practiceCommand} from '../dist/v2/combat/bot.js'

const levels=['easy','normal','hard']
const read=id=>readFileSync(new URL('../data/ironframe_'+id+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext'))
const arenas=[null,...Object.keys(config.arenas)]
const styles=Object.keys(config.styles)
const frames=config.ext.frames.map(f=>f.id)
const limit=60*600

function simulate({level,seed,index}){
  const style=styles[index%4],ally=styles[Math.floor(index/4)%4]
  const frame=frames[Math.floor(index/16)%3],allyFrame=frames[Math.floor(index/48)%3]
  const arena=arenas[(index+Math.floor(index/144))%3]
  const core=new CombatCore(config,{boss:true,teamSize:2,level,seed,arena,frame,allyFrame,
    styles:[style,,ally],weapon:config.styles[style].weapon})
  const still=core.units.map(()=>0)
  let stuck=0,uses=0,repeat=0,lastTarget,focus=0
  while(!core.result&&core.time<limit){
    core.tick(practiceCommand(core,0))
    for(const u of core.units){
      const m=u.mover,p=u.previous
      const intentional=u.boss?u.action||u.collapse||u.pause||u.recovery||
        core.teams[0].some(slot=>{const other=core.units[slot];return Math.hypot(m.x-other.mover.x,m.z-other.mover.z)<=u.radius+other.radius+.2}):
        u.weapon.attack||u.stun||u.down||u.thermal.isGuarding||u.thermal.isOverheated||u.thermal.state==='LandingVent'
      const near=!intentional&&core.towers.some(t=>Math.hypot(m.x-t.x,m.z-t.z)<t.r+u.radius+.6)
      const stationary=near&&p&&Math.hypot(m.x-p.x,m.z-p.z)<.025
      still[u.slot]=stationary?still[u.slot]+1:0
      stuck=Math.max(stuck,still[u.slot])
    }
    for(const event of core.events){
      if(event.type==='awaken'&&event.slot===2)uses++
      if(event.type==='bossWarning'){
        focus=lastTarget===event.target?focus+1:1
        lastTarget=event.target
        repeat=Math.max(repeat,focus)
      }
    }
  }
  return {level,seed,index,result:core.result,sec:core.time/60,stuck,repeat,uses}
}

if(!isMainThread){
  parentPort.postMessage(workerData.map(simulate))
}else{
  const [first='10001',count='432']=process.argv.slice(2),jobs=[]
  for(const level of levels)for(let index=0;index<Number(count);index++){
    // Distribute identical seed/roster combinations across difficulties.
    jobs.push({level,seed:Number(first)+index,index})
  }
  if(!jobs.length)throw Error('Usage: node scripts/measure-team-boss.mjs [firstSeed] [gamesPerDifficulty]')
  const n=Math.min(10,availableParallelism(),jobs.length)
  const groups=await Promise.all(Array.from({length:n},(_,k)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:jobs.filter((_,i)=>i%n===k)})
    worker.on('message',resolve).on('error',reject).on('exit',code=>{if(code)reject(Error('Worker '+code))})
  })))
  const records=groups.flat(),stats=levels.map(level=>{
    const rows=records.filter(r=>r.level===level),games=rows.length,wins=rows.filter(r=>r.result==='win').length
    const worst=rows.reduce((a,b)=>a.stuck>=b.stuck?a:b)
    return {level,games,wins,rate:wins/games,draws:rows.filter(r=>r.result==='draw').length,
      unfinished:rows.filter(r=>!r.result).length,sec:rows.reduce((s,r)=>s+r.sec,0)/games,
      allyAwakens:rows.reduce((s,r)=>s+r.uses,0)/games,stuck:worst.stuck,stuckSeed:worst.seed,
      repeat:Math.max(...rows.map(r=>r.repeat))}
  })
  console.table(stats)
  const [easy,normal,hard]=stats
  if(!(easy.rate>normal.rate&&normal.rate>hard.rate&&normal.rate>=.4&&normal.rate<=.7)||
    stats.some(r=>r.unfinished||r.stuck>180||r.repeat>2))process.exitCode=1
}
