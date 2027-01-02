import {TICK_RATE} from './config.js'

export function decay(u,config){
  if(u.flash)u.flash--
  if(u.delay)u.delay--
  else u.stagger=Math.max(0,u.stagger-config.ext.stagger.decay_per_sec/TICK_RATE)
}

// Lie down. Overheat keeps its own timer and ends as usual.
function fall(u,config){
  const t=u.thermal
  u.down=config.ticks.down
  u.stagger=u.delay=u.stun=u.chain=0
  u.buffer.clear()
  if(t.airborne)u.mover.vy=-config.ext.down.fall_speed_mps
  if(!t.isOverheated)t.rest()
  t.homingCutTicks=0
}

// Resolve each volley against the same guard state, even if it causes shutdown.
export function damage(u,hits,config,units){
  if(!hits.length||!u.hp)return
  const t=u.thermal,guard=t.isGuarding
  u.flash=7
  let held=0,floored=false
  const fresh=new Set()
  for(const hit of hits){
    const {w,damage,stagger}=hit
    if(guard)t.addHeat(w.guard_heat_per_use/w.projectile_count,'guard')
    else{
      hit.connected=true
      if(!hit.counted)fresh.add(hit)
      if(w.category==='melee')held=config.ticks.hitstun
      if(w.knockdown)floored=true
      // Projectiles of one shot share this record, so they heat only once.
      if(t.isRedline&&!hit.heated){
        hit.heated=true
        t.receiveHit()
      }
      const before=u.hp
      u.hp=Math.max(0,u.hp-damage)
      if(u.awaken&&before>u.hp){
        u.awaken.charge(before-u.hp,false)
        units[hit.owner]?.awaken?.charge(before-u.hp,true)
      }
      u.stagger+=stagger
      u.delay=config.ticks.staggerDecayDelay
    }
  }
  if(u.stagger>=config.ext.stagger.threshold){
    u.stagger=0
    held=Math.max(held,config.ticks.stagger)
  }
  if(held){
    u.stun=Math.max(u.stun,held)
    if(!t.isOverheated&&t.state!=='LandingVent')t.rest()
    t.homingCutTicks=0
  }
  // chain counts the attack that caused the stun and every one that lands
  // before the unit can act again. One volley counts once.
  if(u.chain)u.chain+=fresh.size
  else if(held)u.chain=1
  if(u.chain)for(const hit of fresh)hit.counted=true
  if(u.hp&&(floored||u.chain>=config.ext.down.max_chain_hits))fall(u,config)
  if(u.down||u.stun||!u.hp||t.isOverheated)u.weapon.attack=null
}
