// 전투 사건을 멈춤, 흔들림, 진동, 소리로 바꾼다. 전투 결과에는 관여하지 않는다.
const strength={weak:.06,medium:.14,strong:.3}
const impacts={
  standard_rifle:{hold:2,shake:strength.weak,buzz:15,sound:'hit'},
  auto_shotgun:{hold:2,shake:strength.weak,buzz:15,sound:'hit'},
  micro_missile_pod:{hold:1,shake:strength.weak,buzz:10,sound:'blast'},
  railgun:{hold:6,shake:strength.strong,buzz:40,sound:'pierce'},
  strike:{hold:3,shake:strength.medium,buzz:20,sound:'strike'},
  finish:{hold:7,shake:strength.strong,buzz:45,sound:'smash'},
  guard:{hold:2,shake:strength.weak,buzz:15,sound:'guard'},
  dead:{hold:12,shake:strength.strong,buzz:80,sound:'kill'}
}
export function impact({type,stage,weapon}){
  if(type==='guard'||type==='dead')return impacts[type]
  if(type==='hit'&&bossHit[weapon])return bossHit[weapon]
  if(type==='hit')return stage>=3?impacts.finish:stage?impacts.strike:impacts[weapon]
  return null
}
const bossHit={fan:impacts.auto_shotgun,slam:impacts.finish,beam:impacts.railgun,rain:impacts.micro_missile_pod}
const bossSound={fan:'auto_shotgun',slam:'smash',beam:'railgun',rain:'micro_missile_pod'}
const plain={awaken:'awaken',boost:'boost',step:'step',land:'land',down:'down',block:'block'}
// 열기 경고는 내 기체 것만 들린다.
const warnings={redline:'redline',overheat:'overheat'}

// 한 프레임에 실행한 모든 틱의 사건을 받아 할 일을 모은다. 0번이 내 기체다.
export function react(events){
  const out={holds:new Map(),shake:0,buzz:0,sounds:[]}
  const hold=(slot,ticks)=>{if(slot!==undefined)out.holds.set(slot,Math.max(ticks,out.holds.get(slot)??0))}
  for(const e of events){
    const i=impact(e),mine=e.slot===0
    if(mine&&e.type==='awaken'){
      out.shake=Math.max(out.shake,strength.strong)
      out.buzz=Math.max(out.buzz,60)
    }
    if(i){
      hold(e.slot,i.hold);hold(e.by,i.hold)
      if(mine||e.by===0)out.shake=Math.max(out.shake,i.shake)
      if(mine||e.by===0&&e.stage>0&&e.type!=='guard')out.buzz=Math.max(out.buzz,i.buzz)
    }
    const name=i?.sound??(e.type==='bossAttack'?bossSound[e.kind]:e.type==='fire'?e.weapon:plain[e.type]??(mine?warnings[e.type]:undefined))
    if(name)out.sounds.push({name,event:e})
  }
  return out
}

const length=14
// 흔들림은 정한 거리를 넘지 않고 14틱 안에 멈춘다. 겹치면 큰 쪽을 쓴다.
export class Shake {
  constructor(){this.reset()}
  reset(){this.size=0;this.age=length}
  get left(){return this.size*Math.max(0,1-this.age/length)**2}
  hit(size){if(size>this.left){this.size=size;this.age=0}}
  move(dt){
    const swing=this.left*Math.cos(this.age*1.9),tilt=this.age*.55+.9
    this.age=Math.min(length,this.age+dt*60)
    return {x:swing*Math.cos(tilt),y:swing*Math.sin(tilt)}
  }
}
// 짧은 진동이 아직 울리는 긴 진동을 끊지 않게 한다.
export class Buzz {
  constructor(device=globalThis.navigator,now=()=>performance.now()){
    this.device=device;this.now=now;this.until=0
  }
  get works(){return typeof this.device?.vibrate==='function'}
  play(ms){
    const end=this.now()+ms
    if(!this.works||!ms||end<=this.until)return
    this.until=end
    this.device.vibrate(ms)
  }
  stop(){if(this.works&&this.until>this.now())this.device.vibrate(0);this.until=0}
}

// 로봇의 자세만 잠시 멈춘다. 풀린 뒤에는 밀린 동작을 천천히 따라잡는다.
export class Hold {
  constructor(){this.reset()}
  reset(){this.ticks=this.lag=0;this.still=false;this.stage=this.age=undefined}
  add(ticks){this.ticks=Math.max(this.ticks,ticks)}
  // 참이면 이번 프레임의 자세를 그대로 둔다. 타격 자세는 한 번 그린 뒤에 멈춘다.
  step(dt){
    if(dt<=0)return this.still
    if(this.still&&this.ticks>0){
      const n=Math.min(this.ticks,dt*60)
      this.ticks-=n;this.lag+=n
      if(this.ticks<1e-6){this.ticks=0;this.still=false}
      return true
    }
    this.still=this.ticks>0
    if(!this.still)this.lag=Math.max(0,this.lag-.5*dt*60)
    return false
  }
  // 자세에 쓸 공격 시각. 새 공격이 시작되면 밀린 시간을 버린다.
  delay(attack){
    if(!attack||attack.stage!==this.stage||attack.age<this.age)this.lag=0
    this.stage=attack?.stage;this.age=attack?.age
    return attack&&this.lag?{...attack,age:Math.max(0,attack.age-this.lag)}:attack
  }
}

const key='ironframe-duel-feel',defaults={volume:.6,buzz:true,shake:true}
export function loadSettings(store=()=>localStorage){
  try{
    const saved=JSON.parse(store().getItem(key))??{}
    const pick=(k,ok)=>ok(saved[k])?saved[k]:defaults[k],flag=v=>typeof v==='boolean'
    return {volume:pick('volume',v=>Number.isFinite(v)&&v>=0&&v<=1),buzz:pick('buzz',flag),shake:pick('shake',flag)}
  }catch{return {...defaults}}
}
// 저장소를 쓸 수 없어도 이번 대전에는 적용한다.
export function saveSettings(settings,store=()=>localStorage){
  try{store().setItem(key,JSON.stringify(settings))}catch{}
}
