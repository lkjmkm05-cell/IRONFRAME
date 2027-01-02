// 전투 화면의 체력, 게이지, 버튼 표시. 전투 상태를 읽기만 한다.
import {sights} from './sight.js'
import {Radar} from './radar.js'

const $=id=>document.getElementById(id)
export const weapons={standard_rifle:'라이플',auto_shotgun:'샷건',railgun:'레일건',micro_missile_pod:'미사일'}
const states={WalkIdle:'지상',Airborne:'낙하',BoostDash:'대시',AerialAscent:'상승',ChaffStep:'채프 스텝',ShieldGuard:'가드',LandingVent:'착지 방열',OverheatShutdown:'오버히트'}
export const bossNames={fan:'부채꼴 사격',slam:'내려찍기',rain:'유도탄 비',beam:'관통 광선'}
const seconds=ticks=>(ticks/60).toFixed(1)+'초'
export const status=u=>!u.hp?'격파':u.shield?'재출격 보호 '+seconds(u.shield):u.rise?'기상 보호 '+seconds(u.rise):u.down?'쓰러짐':u.stun?'경직':u.melee?'근접 '+u.attack.stage+'타':states[u.state]
// 사격 버튼의 테두리. 평소에는 남은 탄, 장전 중에는 장전된 정도를 나타낸다.
export const fireGauge=(unit,weapon)=>unit.reload?1-unit.reload/weapon.ticks.reload:unit.ammo/weapon.magazine

// 값이 그대로면 DOM을 건드리지 않는다.
const text=(e,v)=>{v=String(v);if(e.shown!==v)e.textContent=e.shown=v}
const level=(e,v)=>{v=Math.max(0,Math.min(1,v)).toFixed(3);if(e.level!==v)e.style.setProperty('--v',e.level=v)}

// 상대 정보판이 레이더나 버튼을 덮지 않는 자리. 막힌 쪽에 따라 왼쪽이나 아래로 비킨다.
// keep보다 왼쪽은 조준 고리의 자리이므로 레이더와 작은 단추는 아래로 피한다.
export function dodge(x,y,width,height,blocks,screen,keep=0){
  x=Math.min(x,screen-width-8);y=Math.max(y,8)
  // 비킨 자리에 다른 버튼이 있을 수 있어 몇 번 되풀이한다.
  for(let i=0;i<4;i++)for(const b of blocks){
    if(x+width<=b.left-1||x>=b.right+1||y+height<=b.top-1||y>=b.bottom+1)continue
    const left=x-(b.left-1-width),down=b.bottom+1-y
    if(b.fixed==='left'||b.fixed!=='down'&&left<=down&&x-left>=keep)x-=left;else y+=down
  }
  return {x,y}
}
const overlaps=(x,y,w,h,b)=>x<b.right&&x+w>b.left&&y<b.bottom&&y+h>b.top

// When the target moves over the controls, find the nearest free rectangle.
// An optimal location touches a screen edge or the boundary of a HUD item.
export function fitPlate(point,w,h,blocks,width,height){
  const fits=(x,y)=>x>=4&&y>=4&&x+w<=width-4&&y+h<=height-4&&!blocks.some(b=>overlaps(x,y,w,h,b))
  if(fits(point.x,point.y))return point
  const xs=[4,width-4-w,point.x],ys=[4,height-4-h,point.y]
  for(const b of blocks){
    xs.push(b.left-w-2,b.right+2)
    ys.push(b.top-h-2,b.bottom+2)
  }
  let best=point,distance=Infinity
  for(const x of xs)for(const y of ys){
    const d=(x-point.x)**2+(y-point.y)**2
    if(d<distance&&fits(x,y)){best={x,y};distance=d}
  }
  return best
}
export class Hud {
  constructor(){
    this.buttons=Object.fromEntries([...document.querySelectorAll('[data-control]')].map(b=>[b.dataset.control,b]))
    this.radar=new Radar($('radar'))
  }
  // 로봇을 만들 때 쓴 사진. 기본 기체에는 그림 문장을 보인다.
  portrait(url){
    const image=$('portrait')
    if(this.face===url)return
    this.face=url
    image.hidden=!url;$('emblem').hidden=!!url
    if(url)image.src=url;else image.removeAttribute('src')
  }
  update(state,core,sight,{squad,enemyName}){
    const {unit,enemy,range,supply,hidden}=state,{config}=core,limit=config.ext.stagger.threshold
    const label=(u,name)=>name+(u.frame==='stripped_emergency'?' · 응급':'')
    text($('pilot-name'),label(unit,'내 기체'))
    text($('squad'),squad)
    text($('target-name'),label(enemy,enemyName))
    for(const [u,hp,max,bar,poise,note] of [[unit,'own','own-max','life','poise','state'],[enemy,'foe','foe-max','foelife','foepoise','condition']]){
      text($(hp),Math.ceil(u.hp));text($(max),'/'+u.maxHp)
      level($(bar),u.hp/u.maxHp)
      $(bar).classList.toggle('low',u.hp<u.maxHp*.3)
      level($(poise),u.stagger/limit)
      text($(note),u===enemy&&u.awakening?.left?'각성 '+seconds(u.awakening.left):status(u))
    }
    if(enemy.boss)this.boss(state,core.boss.rules,enemyName,sight)
    else if(supply)for(const [i,id] of ['ours','theirs'].entries()){
      level($(id),supply[i]/core.supply.pool)
      text($(id+'-value'),supply[i]+'%')
    }
    // 가려진 상대까지의 거리는 알려 주지 않는다.
    text($('range'),sight.state==='veil'||hidden?'— m':range.toFixed(1)+' m')
    text($('lock'),enemy.hp?sights[sight.state].label:'')
    const {fire,melee}=this.buttons,gun=config.weapons[core.player.weapon.id]
    const wait=core.player.weapon.cooldown.melee
    level(fire,fireGauge(unit,gun))
    fire.classList.toggle('loading',!!unit.reload)
    fire.classList.toggle('wait',!!unit.cooldown)
    text($('ammo'),unit.ammo)
    text($('reload'),unit.reload?seconds(unit.reload):weapons[gun.id])
    level(melee,1-wait/config.strikes[0].ticks.cooldown)
    melee.classList.toggle('near',sight.near)
    const down=unit.state==='OverheatShutdown'
    for(const b of Object.values(this.buttons))b.classList.toggle('off',down&&b!==this.buttons.awaken)
    const a=unit.awakening
    this.buttons.awaken.hidden=!a?.full
    $('awake-bar').hidden=!a
    if(a){
      level($('awake-bar'),a.left?a.left/a.duration:a.gauge/a.capacity)
      text($('awake-value'),a.left?'각성 '+seconds(a.left):a.full?'각성 가능':'각성 '+Math.floor(a.gauge/a.capacity*100)+'%')
      $('awake-bar').classList.toggle('lit',a.full||!!a.left)
    }
    const share=unit.heat/config.balance.thermal_system.max_heat
    text($('heat-value'),down?'오버히트 '+seconds(unit.stateTicks):Math.round(share*100)+'%')
    level($('heat'),share)
    $('heat').className=down?'overheat':unit.redline?'redline':''
  }
  boss({unit,enemy:b,others,supply,range,hidden},r,name,sight){
    text($('boss-phase'),b.phase+'단계')
    text($('boss-name'),name)
    text($('boss-hp'),Math.ceil(b.hp)+' / '+b.maxHp)
    level($('boss-life'),b.hp/b.maxHp)
    level($('boss-impact'),b.stagger/r.stagger_threshold)
    if(this.rules!==r){
      this.rules=r
      r.phase_hp_ratios.forEach((n,i)=>$('boss-life').children[i].style.left=n*100+'%')
    }
    text($('boss-supply'),'보급 '+supply[0]+'%')
    text($('boss-range'),hidden?'가림':sights[sight.state].label+' '+Math.round(range)+'m')
    const ally=others[0]
    $('boss-ally').hidden=!ally
    if(ally){
      text($('boss-ally-hp'),Math.ceil(ally.hp)+' / '+ally.maxHp)
      text($('boss-ally-state'),ally.awakening?.left?'각성 '+seconds(ally.awakening.left):status(ally))
    }
    text($('boss-status'),b.collapse?'무너짐 '+seconds(b.collapse):b.pause?'단계 전환':'충격 '+Math.floor(b.stagger)+' / '+r.stagger_threshold)
  }
  placeBoss(at,state,marks){
    const tag=$('sight'),a=state.enemy.warning
    tag.hidden=!a||!!state.result||marks.some(m=>m.name)
    if(tag.hidden)return
    tag.className='telegraph'+(a.locked?' fixed':'')
    const split=innerWidth<innerHeight&&innerWidth<=700?'\n':' · '
    const aimed=state.others.length&&a.kind!=='slam'?(state.enemy.target===state.unit.slot?'나 ':'아군 '):''
    text(tag,bossNames[a.kind]+split+aimed+(a.locked?'고정':a.left?seconds(a.left):'발사'))
    const w=tag.offsetWidth,h=tag.offsetHeight
    const point={x:(at?.x??innerWidth/2)-w/2,y:(at?.y??innerHeight*.4)-h-3}
    if(split==='\n'){
      const pilot=$('pilot').getBoundingClientRect(),radar=$('radar').getBoundingClientRect()
      point.x=(pilot.right+radar.left-w)/2
      point.y=Math.min(point.y,pilot.top+24)
    }
    const {x,y}=fitPlate(point,w,h,this.blocks(),innerWidth,innerHeight)
    tag.style.transform='translate('+x+'px,'+y+'px)'
  }
  // 자리는 화면 크기나 방식이 바뀔 때만 다시 잰다.
  blocks(){
    const key=innerWidth+'x'+innerHeight+$('hud').className+this.buttons.awaken.hidden+$('awake-bar').hidden+$('notice').textContent
    if(this.key!==key){
      this.key=key
      const controls=Object.values(this.buttons).filter(b=>!b.hidden)
      const notices=$('notice').textContent?[$('notice')]:[]
      this.list=[...notices,$('boss-panel'),$('pilot'),$('radar'),$('setup'),$('pause'),$('versus'),$('meters'),$('pad'),...controls].filter(e=>!e.hidden).map(e=>{
        const {left,right,top,bottom}=e.getBoundingClientRect()
        return {left,right,top,bottom,fixed:controls.includes(e)?'left':e===$('pilot')?'down':''}
      })
    }
    return this.list
  }
  // 상대 정보는 조준 고리 옆에 둔다. 상대가 화면 밖이면 위쪽 가운데로 옮긴다.
  place(at,sight){
    const tag=$('sight'),plate=$('target')
    tag.hidden=!at
    plate.classList.toggle('inline-lock',!at)
    plate.classList.toggle('docked',!at)
    if(!at){
      plate.style.transform=''
      if($('notice').textContent){
        const box=plate.getBoundingClientRect()
        const {x,y}=fitPlate(box,box.width,box.height,this.blocks(),innerWidth,innerHeight)
        plate.style.transform='translate(calc(-50% + '+(x-box.x)+'px),'+(y-box.y)+'px)'
      }
      return
    }
    text(tag,sights[sight.state].label)
    tag.className=sight.state
    tag.style.transform='translate('+at.x.toFixed(1)+'px,'+at.y.toFixed(1)+'px) translate(-50%,-100%)'
    const blocks=this.blocks(),box=tag.getBoundingClientRect()
    const inline=box.top<0||blocks.some(b=>overlaps(box.x,box.y,box.width,box.height,b))
    tag.hidden=inline
    plate.classList.toggle('inline-lock',inline)
    const {offsetWidth:width,offsetHeight:height}=plate
    const point=dodge(at.edge+8,at.middle-height/2,width,height,blocks,innerWidth,at.edge)
    const obstacles=inline?blocks:[...blocks,box]
    const {x,y}=fitPlate(point,width,height,obstacles,innerWidth,innerHeight)
    plate.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)'
  }
  scan(state,core){
    const {unit,enemy}=state
    this.radar.draw(state,Math.atan2(enemy.x-unit.x,unit.z-enemy.z),core.towers,slot=>core.hiddenFor(0,slot)>0)
  }
}
