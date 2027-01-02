import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {readFileSync} from 'node:fs'
import {createConfig} from '../dist/v2/combat/config.js'
import {CombatCore} from '../dist/v2/combat/core.js'
import {Bot,practiceCommand} from '../dist/v2/combat/bot.js'

const read=id=>readFileSync(new URL('../data/ironframe_'+id+'.json',import.meta.url),'utf8')
const config=createConfig(read('combat_balance'),read('runtime_ext'))
const levels=Object.keys(config.levels),styles=Object.keys(config.styles),arenas=[...Object.keys(config.arenas),null]
const games=200
function measure([a,b,x,y]){
  let won=0,ticks=0,uses=0,longest=0
  for(let i=0;i<games;i++){
    const swap=i%2,seed=i+1,[s,t]=swap?[y,x]:[x,y]
    const c=new CombatCore(config,{teamSize:1,distance:60,arena:arenas[i%3],weapon:config.styles[s].weapon,level:swap?a:b,styles:[s,t],seed})
    c.bots[0]=new Bot(0,config.levels[swap?b:a],config.styles[s],seed)
    const still=[0,0]
    while(!c.result&&c.time<18000){
      c.tick(practiceCommand(c,0))
      for(const e of c.events)if(e.type==='awaken')uses++
      for(const u of c.units){
        const {slot,mover:m,previous:p}=u
        const busy=u.down||u.stun||u.weapon.attack||u.thermal.isOverheated||u.thermal.isGuarding
        const stopped=p&&!busy&&Math.hypot(m.x-p.x,m.z-p.z)<.05&&c.towers.some(t=>Math.hypot(m.x-t.x,m.z-t.z)<t.r+1.1)
        still[slot]=stopped?still[slot]+1:0
        longest=Math.max(longest,still[slot])
      }
    }
    if(!c.result)throw Error('timeout '+[a,b,x,y,seed])
    won+=c.result==='draw'?.5:+((c.result==='win')!==!!swap)
    ticks+=c.time
  }
  return {a,b,x,y,won,ticks,uses,longest}
}
if(!isMainThread){
  for(const job of workerData)parentPort.postMessage(measure(job))
}else{
  const jobs=[]
  for(const [i,l] of levels.entries())for(const [j,x] of styles.entries()){
    if(i)jobs.push([l,levels[i-1],x,x])
    for(const y of styles.slice(j+1))jobs.push([l,l,x,y])
  }
  const results=[],n=Math.min(10,availableParallelism())
  await Promise.all(Array.from({length:n},(_,k)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:jobs.filter((_,j)=>j%n===k)})
    w.on('message',r=>{results.push(r);console.log(r.a,r.b,r.x,r.y,r.won,r.longest)})
    w.on('error',reject).on('exit',code=>code?reject(Error('exit '+code)):resolve())
  })))
  function summary(rows){
    const count=rows.length*games
    return {count,sec:rows.reduce((sum,r)=>sum+r.ticks,0)/count/60,uses:rows.reduce((sum,r)=>sum+r.uses,0)/count/2,
      stuck:Math.max(...rows.map(r=>r.longest))}
  }
  for(const l of levels){
    const rows=results.filter(r=>r.a===l&&r.b===l)
    console.log(l,summary(rows))
    for(const s of styles){
      const win=rows.reduce((sum,r)=>sum+(r.x===s?r.won:r.y===s?games-r.won:0),0)/(games*(styles.length-1))
      const higher=results.find(r=>r.a===l&&r.b!==l&&r.x===s)?.won??games
      console.log(s,win*100,higher/games*100)
      if(win<.35||win>.65||higher/games<.65)process.exitCode=1
    }
  }
  const total=summary(results)
  console.log(total)
  if(total.sec<45||total.sec>120||total.uses<1||total.uses>2.5||total.stuck>180)process.exitCode=1
}
