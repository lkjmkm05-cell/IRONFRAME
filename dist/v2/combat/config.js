// Validates the two balance files and converts every duration to 60Hz ticks.
// The rules follow combat_balance.schema.json v1.0.0. The copy supplied with
// the project stops inside redline_system, so the rules from there on are
// derived from the v0.1.0-prototype data and are equally strict.
import {layoutIssues,mirror} from './arena.js'

export const TICK_RATE=60
export const blade='pile_bunker_blade'
export const files={balance:'ironframe_combat_balance.json',ext:'ironframe_runtime_ext.json'}

export class ConfigError extends Error {
  constructor(issues){
    super(issues.join('\n'))
    this.name='ConfigError'
    this.issues=issues
  }
}

const number=({min=-Infinity,above=-Infinity,max=Infinity,integer=false}={})=>(v,path,issues)=>{
  if(typeof v!=='number'||!Number.isFinite(v)||integer&&!Number.isInteger(v))issues.push(path+': '+(integer?'정수':'숫자')+'가 필요합니다')
  else if(v<min||v<=above||v>max)issues.push(path+': 허용 범위를 벗어났습니다 ('+v+')')
}
const any=number(),zeroUp=number({min:0}),positive=number({above:0})
const ratio=number({min:0,max:1}),count=number({min:1,integer:true})
const text=(v,path,issues)=>{if(typeof v!=='string')issues.push(path+': 문자열이 필요합니다')}
const flag=(v,path,issues)=>{if(typeof v!=='boolean')issues.push(path+': true 또는 false가 필요합니다')}
const oneOf=(...list)=>(v,path,issues)=>{if(!list.includes(v))issues.push(path+': '+list.join(', ')+' 중 하나여야 합니다')}
const orNull=rule=>(v,path,issues)=>{if(v!==null)rule(v,path,issues)}
const optional=rule=>Object.assign((v,path,issues)=>rule(v,path,issues),{optional:true})
const list=rule=>(v,path,issues)=>{
  if(!Array.isArray(v)||!v.length)issues.push(path+': 비어 있지 않은 배열이 필요합니다')
  else v.forEach((x,i)=>rule(x,path+'['+i+']',issues))
}
const table=rule=>(v,path,issues)=>{
  if(!v||typeof v!=='object'||Array.isArray(v))issues.push(path+': 객체가 필요합니다')
  else for(const [key,x] of Object.entries(v))rule(x,path+'.'+key,issues)
}
const object=fields=>(v,path,issues)=>{
  if(!v||typeof v!=='object'||Array.isArray(v)){issues.push((path||'전체')+': 객체가 필요합니다');return}
  const at=key=>path?path+'.'+key:key
  for(const key of Object.keys(v))if(!Object.hasOwn(fields,key))issues.push(at(key)+': 정의되지 않은 필드입니다')
  for(const [key,rule] of Object.entries(fields)){
    if(Object.hasOwn(v,key))rule(v[key],at(key),issues)
    else if(!rule.optional)issues.push(at(key)+': 필수 값이 없습니다')
  }
}

const balanceRule=object({
  metadata:object({schema_version:text,balance_version:text,reference_fps:number({min:30,integer:true}),
    arena_size_m:object({width:positive,depth:positive}),notes:optional(text)}),
  base_movement:object({walk_speed_mps:positive,boost_dash_speed_mps:positive}),
  thermal_system:object({
    max_heat:positive,
    boost_dash:object({ignition_heat:zeroUp,startup_sec:zeroUp,sustain_heat_per_sec:zeroUp}),
    aerial_ascent_heat_per_sec:zeroUp,
    chaff_step:object({heat_cost:zeroUp,duration_sec:positive,homing_cut_window_sec:zeroUp}),
    cancel_extra_heat:zeroUp,
    shield_guard:object({deploy_sec:zeroUp,sustain_heat_per_sec:zeroUp,hit_heat_min:zeroUp,hit_heat_max:zeroUp}),
    cooling:object({air_passive_cool_per_sec:zeroUp,ground_passive_cool_per_sec:zeroUp,ground_passive_cool_delay_sec:zeroUp,
      landing_vent_normal_recovery_sec:zeroUp,landing_vent_redline_recovery_sec:zeroUp}),
    overheat:object({shutdown_recovery_sec:positive,ground_speed_mult:ratio,can_boost:flag,can_step:flag,can_cancel:flag}),
  }),
  redline_system:object({min_heat:zeroUp,max_heat:positive,melee_damage_mult:positive,ranged_damage_mult:positive,
    dash_speed_mult:positive,stagger_mult:positive,extra_landing_recovery_sec:zeroUp,extra_heat_on_hit_received:zeroUp}),
  frames:list(object({id:text,display_name:text,dash_speed_mult:positive,heat_gain_mult:positive,
    landing_recovery_offset_sec:any,guard_heat_mult:positive,is_emergency_mode:flag,notes:optional(text)})),
  weapons:list(object({id:text,display_name:text,category:oneOf('melee','close_range','mid_range','mid_long_range','long_range'),
    fcs_sync_min_m:zeroUp,fcs_sync_max_m:positive,unsync_max_range_m:positive,
    speed_initial_mps:positive,speed_max_mps:positive,tracking_strength:oneOf('strong','medium','weak','weak_pre_fire'),
    heat_per_use:zeroUp,tactical_role:optional(text)})),
})
const duration=number({min:1/TICK_RATE})
const attack={warning_sec:duration,recovery_sec:duration,damage:positive}
const bossDifficulty=object({warning_mult:positive,interval_mult:positive,fan_count:count,rain_count:count})
const bossRule=object({
  team_attack_weight:object({fan:count,slam:count,rain:count,beam:count}),
  team_max_hp:count,team_collapse_sec:duration,team_approach_angle_deg:number({min:0,max:75}),team_fan_lock_sec:duration,team_fan_lead_mult:ratio,team_recovery_mult:number({above:0,max:1}),team_interval_mult:number({above:0,max:1}),difficulty:object({easy:bossDifficulty,normal:bossDifficulty,hard:bossDifficulty}),
  max_hp:count,radius_m:positive,height_m:positive,walk_speed_mps:positive,approach_angle_deg:number({min:0,max:75}),
  stagger_threshold:positive,collapse_sec:duration,decay_delay_sec:duration,decay_per_sec:positive,
  phase_pause_sec:duration,phase_hp_ratios:list(number({above:0,max:1})),interval_sec:list(duration),
  hp_dealt_per_point:positive,repeat_limit:count,weapon_mult:object({micro_missile_pod:number({min:1}),railgun:number({min:1})}),
  fan:object({...attack,count,angle_deg:number({above:0,max:180}),speed_mps:positive}),
  slam:object({...attack,radius_m:positive,clearance_m:positive}),
  rain:object({...attack,count,volley_sec:duration,speed_mps:positive,turn_deg_per_sec:positive}),
  beam:object({...attack,lock_sec:duration,range_m:positive,width_m:positive}),
})
const extRule=object({
  boss:bossRule,
  metadata:object({ext_version:text,requires_balance_version:text,notes:optional(text)}),
  physics:object({gravity_mps2:positive,jump_initial_speed_mps:zeroUp,ascent_speed_mps:positive,max_altitude_m:positive,unit_radius_m:positive,unit_height_m:positive}),
  timing:object({input_buffer_sec:zeroUp,stagger_duration_sec:positive,respawn_invuln_sec:zeroUp}),
  boost_dash:object({min_active_sec:zeroUp}),
  awakening:object({enabled:flag,capacity:count,hp_lost_per_point:positive,hp_dealt_per_point:positive,
    duration_sec:number({min:1/TICK_RATE}),action_heat_mult:number({above:0,max:1}),dash_speed_mult:number({min:1}),
    easy_delay_sec:zeroUp,trigger_heat:positive,trigger_hp_ratio:ratio}),
  chaff_step:object({distance_m:positive}),
  melee:object({sync_lunge_max_sec:zeroUp,chain_min_sec:zeroUp,chain_max_sec:positive,hitstun_sec:positive,
    followups:list(object({damage:zeroUp,stagger:zeroUp,windup_sec:zeroUp,active_sec:positive,recovery_sec:zeroUp,knockdown:flag}))}),
  down:object({max_chain_hits:count,duration_sec:positive,rise_protect_sec:zeroUp,fall_speed_mps:zeroUp}),
  stagger:object({threshold:positive,decay_delay_sec:zeroUp,decay_per_sec:zeroUp}),
  supply:object({team_supply_pool:positive,stripped_hp_ratio:number({above:0,max:1})}),
  arenas:list(object({id:text,name:text,tower_height_m:positive,
    towers:list(object({x_m:zeroUp,z_m:zeroUp,radius_m:positive}))})),
  bots:object({
    levels:list(object({id:text,name:text,reaction_sec:number({min:0,max:1}),dodge:ratio,guard:ratio,fire_gap_mult:positive,weave_sec:positive,
      combo:count,step_link:flag,heat_limit:positive,punish:flag,hide:oneOf('never','reload','danger')})),
    styles:list(object({id:text,name:text,weapon:text,near_m:zeroUp,far_m:positive,melee_m:zeroUp,pace:table(positive)}))}),
  frames:list(object({id:text,max_hp:count,supply_weight:positive})),
  weapons:list(object({id:text,projectile_count:count,damage:zeroUp,stagger:zeroUp,guard_heat_per_use:zeroUp,
    windup_sec:zeroUp,active_sec:positive,recovery_sec:zeroUp,cooldown_sec:zeroUp,
    magazine:orNull(count),reload_sec:orNull(positive),turn_rate_deg_per_sec:zeroUp,accel_mps2:zeroUp,
    projectile_radius_m:positive,spread_full_angle_deg:number({min:0,max:180})})),
})

const landingSeconds=(balance,frame,redline)=>Math.max(.05,
  balance.thermal_system.cooling.landing_vent_normal_recovery_sec+
  (redline?balance.redline_system.extra_landing_recovery_sec:0)+frame.landing_recovery_offset_sec)

// Checks that need more than one field. They run only on well-formed data.
function consistency(b,e){
  const inBalance=[],inExt=[]
  const heat=b.thermal_system,red=b.redline_system,cool=heat.cooling,guard=heat.shield_guard
  if(b.metadata.reference_fps!==TICK_RATE)inBalance.push('metadata.reference_fps: 전투 틱은 '+TICK_RATE+'이어야 합니다')
  if(Math.abs(cool.landing_vent_normal_recovery_sec+red.extra_landing_recovery_sec-cool.landing_vent_redline_recovery_sec)>=1e-4)
    inBalance.push('landing_vent_redline_recovery_sec: 일반 착지와 레드라인 추가 경직의 합과 다릅니다')
  if(red.min_heat>=heat.max_heat||red.max_heat>heat.max_heat||red.min_heat>=red.max_heat)
    inBalance.push('redline_system: 열기 구간이 올바르지 않습니다')
  if(heat.chaff_step.homing_cut_window_sec>heat.chaff_step.duration_sec)
    inBalance.push('chaff_step.homing_cut_window_sec: 스텝 시간보다 깁니다')
  for(const key of ['can_boost','can_step','can_cancel'])
    if(heat.overheat[key])inBalance.push('overheat.'+key+': 오버히트 중 기동은 지원하지 않습니다')
  if(guard.hit_heat_min>guard.hit_heat_max)inBalance.push('shield_guard.hit_heat_min: 최댓값보다 큽니다')
  for(const w of b.weapons){
    if(w.fcs_sync_min_m>=w.fcs_sync_max_m)inBalance.push(w.id+'.fcs_sync_min_m: 최대 거리보다 작아야 합니다')
    if(w.speed_initial_mps>w.speed_max_mps)inBalance.push(w.id+'.speed_initial_mps: 최대 탄속보다 큽니다')
  }
  if(b.frames.filter(f=>f.is_emergency_mode).length!==1)inBalance.push('frames: 응급 기체는 하나여야 합니다')
  const unique=(items,path,issues)=>{
    if(new Set(items.map(x=>x.id)).size!==items.length)issues.push(path+': id가 중복됩니다')
  }
  unique(b.frames,'frames',inBalance);unique(b.weapons,'weapons',inBalance)
  unique(e.frames,'frames',inExt);unique(e.weapons,'weapons',inExt);unique(e.arenas,'arenas',inExt)
  const a=e.awakening,melee=b.weapons.find(w=>w.id===blade)
  if(a.trigger_heat>heat.max_heat)inExt.push('awakening.trigger_heat: 최대 열기를 넘었습니다')
  const dash=b.base_movement.boost_dash_speed_mps*Math.max(a.dash_speed_mult,b.redline_system.dash_speed_mult)
  if(!melee||b.frames.some(f=>dash*f.dash_speed_mult>=melee.speed_initial_mps))
    inExt.push('awakening.dash_speed_mult: 모든 기체에서 근접 돌진보다 느려야 합니다')
  const {levels,styles}=e.bots
  unique(levels,'bots.levels',inExt);unique(styles,'bots.styles',inExt)
  levels.slice(1).forEach((l,i)=>{
    if(l.reaction_sec>=levels[i].reaction_sec)inExt.push('bots.levels.'+l.id+'.reaction_sec: 앞 난이도보다 짧아야 합니다')
  })
  if(!levels.some(l=>l.id==='normal'))inExt.push('bots.levels: normal이 필요합니다')
  for(const s of styles){
    if(Object.keys(s.pace).sort().join()!==levels.map(l=>l.id).sort().join())inExt.push('bots.styles.'+s.id+'.pace: 난이도마다 값이 하나씩 필요합니다')
    const w=b.weapons.find(w=>w.id===s.weapon)
    if(!w||w.category==='melee')inExt.push('bots.styles.'+s.id+'.weapon: 사격 무장이 아닙니다')
    else if(s.near_m<w.fcs_sync_min_m||s.far_m>w.fcs_sync_max_m||s.near_m>=s.far_m)
      inExt.push('bots.styles.'+s.id+'.near_m: 무장의 동기화 거리를 벗어났습니다')
  }
  for(const a of e.arenas)inExt.push(...layoutIssues(a,b.metadata.arena_size_m,e.physics).map(x=>'arenas.'+a.id+'.'+x))

  const boss=e.boss,{fan,slam,rain,beam,phase_hp_ratios:hp}=boss
  for(const arena of e.arenas){
    const towers=mirror(arena.towers)
    if(boss.height_m>=arena.tower_height_m)inExt.push('boss.height_m: 탑보다 낮아야 합니다')
    if(towers.some((a,i)=>towers.slice(i+1).some(t=>Math.hypot(a.x-t.x,a.z-t.z)-a.r-t.r<=boss.radius_m*2)))
      inExt.push('boss.radius_m: 탑 사이를 통과할 수 없습니다')
  }
  const reserve=Math.floor(Math.min(...e.frames.map(f=>f.max_hp))*e.supply.stripped_hp_ratio)
  if(Math.max(fan.damage*fan.count,slam.damage,rain.damage*rain.count,beam.damage)>=reserve)
    inExt.push('boss.damage: 한 번의 공격으로 응급 기체가 격파됩니다')
  if(beam.lock_sec>beam.warning_sec||Math.round(beam.lock_sec*TICK_RATE)*b.base_movement.walk_speed_mps/TICK_RATE<=beam.width_m/2+e.physics.unit_radius_m)
    inExt.push('boss.beam.lock_sec: 고정 후 걸어서 피할 수 있어야 합니다')
  const {easy,normal,hard}=boss.difficulty
  const countsMatch=normal.fan_count===fan.count&&normal.rain_count===rain.count&&
    hard.fan_count===fan.count&&hard.rain_count===rain.count&&easy.fan_count<=fan.count&&easy.rain_count<=rain.count
  if(!countsMatch)inExt.push('boss.difficulty: 탄 수가 기본 공격 수치와 맞지 않습니다')
  for(const [id,d] of Object.entries(boss.difficulty)){
    if(Math.round(fan.warning_sec*d.warning_mult*TICK_RATE)<Math.round(boss.team_fan_lock_sec*TICK_RATE))
      inExt.push('boss.difficulty.'+id+': 부채꼴 알림이 방향 고정 시간보다 짧습니다')
    if(Math.round(beam.warning_sec*d.warning_mult*TICK_RATE)<Math.round(beam.lock_sec*TICK_RATE))
      inExt.push('boss.difficulty.'+id+': 광선 알림이 방향 고정 시간보다 짧습니다')
  }
  if(hp.length!==2||hp[0]>=1||hp[0]<=hp[1]||boss.interval_sec.length!==3)
    inExt.push('boss.phase_hp_ratios: 세 단계의 HP 경계와 간격을 확인하세요')
  if(e.metadata.requires_balance_version!==b.metadata.balance_version)
    inExt.push('metadata.requires_balance_version: 원본 버전 '+b.metadata.balance_version+'과 다릅니다')
  const sameIds=(expected,actual,path)=>{
    for(const id of expected)if(!actual.includes(id))inExt.push(path+': '+id+' 수치가 없습니다')
    for(const id of actual)if(!expected.includes(id))inExt.push(path+': '+id+'는 원본에 없습니다')
  }
  sameIds(b.frames.filter(f=>!f.is_emergency_mode).map(f=>f.id),e.frames.map(f=>f.id),'frames')
  sameIds(b.weapons.map(w=>w.id),e.weapons.map(w=>w.id),'weapons')
  for(const w of e.weapons){
    if(w.guard_heat_per_use<guard.hit_heat_min||w.guard_heat_per_use>guard.hit_heat_max)
      inExt.push(w.id+'.guard_heat_per_use: 원본 범위 '+guard.hit_heat_min+'~'+guard.hit_heat_max+'을 벗어났습니다')
    if((w.magazine===null)!==(w.reload_sec===null))inExt.push(w.id+'.reload_sec: 탄창과 함께 지정해야 합니다')
  }
  const {followups,chain_min_sec,chain_max_sec,hitstun_sec}=e.melee,first=e.weapons.find(w=>w.id===blade)
  if(chain_min_sec>chain_max_sec)inExt.push('melee.chain_min_sec: 이어 치기 최대 시간보다 깁니다')
  followups.forEach((next,i)=>{
    if(chain_max_sec+next.windup_sec>=hitstun_sec)inExt.push('melee.hitstun_sec: '+(i+2)+'타가 닿기 전에 히트 경직이 풀립니다')
    if((followups[i-1]??first)?.recovery_sec<chain_max_sec)inExt.push('melee.chain_max_sec: '+(i+1)+'타의 회수 시간보다 깁니다')
  })
  return {inBalance,inExt}
}

function freeze(value){
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.freeze(value)
    Object.values(value).forEach(freeze)
  }
  return value
}

export function createConfig(balanceText,extText){
  const issues=[]
  function parse(source,rule,name){
    let value
    try{value=JSON.parse(source)}
    catch(e){issues.push(name+': JSON 문법 오류 · '+e.message);return}
    const found=[]
    rule(value,'',found)
    issues.push(...found.map(x=>name+': '+x))
    return value
  }
  const balance=parse(balanceText,balanceRule,files.balance),ext=parse(extText,extRule,files.ext)
  if(!issues.length){
    const {inBalance,inExt}=consistency(balance,ext)
    issues.push(...inBalance.map(x=>files.balance+': '+x),...inExt.map(x=>files.ext+': '+x))
  }
  if(issues.length)throw new ConfigError(issues)

  const tick=sec=>Math.round(sec*TICK_RATE)
  const heat=balance.thermal_system,frames={},weapons={}
  for(const f of balance.frames){
    const extra=ext.frames.find(x=>x.id===f.id)
    frames[f.id]={...f,...extra,landingTicks:{normal:tick(landingSeconds(balance,f,false)),redline:tick(landingSeconds(balance,f,true))}}
  }
  for(const w of balance.weapons){
    const extra=ext.weapons.find(x=>x.id===w.id)
    weapons[w.id]={...w,...extra,ticks:{windup:tick(extra.windup_sec),active:tick(extra.active_sec),recovery:tick(extra.recovery_sec),
      cooldown:tick(extra.cooldown_sec),reload:extra.reload_sec===null?null:tick(extra.reload_sec)}}
  }
  // The first strike is the weapon itself. Follow-ups replace only its own numbers.
  const strikes=[weapons[blade],...ext.melee.followups.map(f=>({...weapons[blade],...f,ticks:{...weapons[blade].ticks,
    windup:tick(f.windup_sec),active:tick(f.active_sec),recovery:tick(f.recovery_sec)}}))]
  const arenas=Object.fromEntries(ext.arenas.map(a=>[a.id,{id:a.id,name:a.name,height:a.tower_height_m,towers:mirror(a.towers)}]))
  return freeze({balance,ext,frames,weapons,strikes,arenas,
    boss:{...ext.boss,interval:ext.boss.interval_sec.map(tick),pause:tick(ext.boss.phase_pause_sec),
      collapse:tick(ext.boss.collapse_sec),delay:tick(ext.boss.decay_delay_sec),
      lock:tick(ext.boss.beam.lock_sec),volley:tick(ext.boss.rain.volley_sec),
      attacks:Object.fromEntries(['fan','slam','rain','beam'].map(id=>{
        const a=ext.boss[id]
        return [id,{...a,id,warning:tick(a.warning_sec),recovery:tick(a.recovery_sec)}]
      }))},
    awakening:{...ext.awakening,duration:tick(ext.awakening.duration_sec),easyDelay:tick(ext.awakening.easy_delay_sec)},
    levels:Object.fromEntries(ext.bots.levels.map(l=>[l.id,{...l,reaction:tick(l.reaction_sec),weave:tick(l.weave_sec)}])),
    styles:Object.fromEntries(ext.bots.styles.map(s=>[s.id,s])),ticks:{
    dashStartup:tick(heat.boost_dash.startup_sec),dashMinActive:tick(ext.boost_dash.min_active_sec),guardDeploy:tick(heat.shield_guard.deploy_sec),
    inputBuffer:tick(ext.timing.input_buffer_sec),homingCut:tick(heat.chaff_step.homing_cut_window_sec),
    chaffStep:tick(heat.chaff_step.duration_sec),groundCoolDelay:tick(heat.cooling.ground_passive_cool_delay_sec),
    stagger:tick(ext.timing.stagger_duration_sec),staggerDecayDelay:tick(ext.stagger.decay_delay_sec),
    overheat:tick(heat.overheat.shutdown_recovery_sec),respawnInvuln:tick(ext.timing.respawn_invuln_sec),
    syncLungeMax:tick(ext.melee.sync_lunge_max_sec),chainMin:tick(ext.melee.chain_min_sec),chainMax:tick(ext.melee.chain_max_sec),
    hitstun:tick(ext.melee.hitstun_sec),down:tick(ext.down.duration_sec),rise:tick(ext.down.rise_protect_sec),
  }})
}
