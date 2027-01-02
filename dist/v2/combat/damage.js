import {TICK_RATE} from './config.js'

export function decay(u,config){
  if(u.flash)u.flash--
  if(u.delay)u.delay--
  else u.stagger=Math.max(0,u.stagger-config.ext.stagger.decay_per_sec/TICK_RATE)
}

// Resolve each volley against the same guard state, even if it causes shutdown.
export function damage(u,hits,config){
  if(!hits.length||!u.hp)return
  const t=u.thermal,guard=t.isGuarding
  u.flash=7
  for(const hit of hits){
    const {w,damage,stagger}=hit
    if(guard)t.addHeat(w.guard_heat_per_use/w.projectile_count,'guard')
    else{
      // Projectiles of one shot share this record, so they heat only once.
      if(t.isRedline&&!hit.heated){
        hit.heated=true
        t.receiveHit()
      }
      u.hp=Math.max(0,u.hp-damage)
      u.stagger+=stagger
      u.delay=config.ticks.staggerDecayDelay
    }
  }
  if(u.stagger>=config.ext.stagger.threshold){
    u.stagger=0
    u.stun=config.ticks.stagger
    if(!t.isOverheated&&t.state!=='LandingVent')t.rest()
    t.homingCutTicks=0
  }
  if(u.stun||!u.hp||t.isOverheated)u.weapon.attack=null
}
