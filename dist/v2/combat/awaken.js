// Owned by the seat, not by the frame that happens to be deployed.
export class Awakening {
  constructor(rules,training){
    this.rules=rules
    this.training=training
    this.gauge=training?rules.capacity:0
    this.left=this.readyTicks=this.troubleTicks=0
  }
  get full(){return this.gauge>=this.rules.capacity}
  charge(hp,dealt,perPoint){
    if(this.left||this.full)return
    const r=this.rules
    this.gauge=Math.min(r.capacity,this.gauge+hp/(perPoint??(dealt?r.hp_dealt_per_point:r.hp_lost_per_point)))
  }
  start(u,config){
    const {thermal:t,weapon:w}=u
    if(!this.full||!u.hp||u.down||t.state==='LandingVent')return false
    this.gauge=this.readyTicks=this.troubleTicks=0
    this.left=this.rules.duration
    t.heat=0
    if(t.isOverheated)t.rest()
    u.stun=u.chain=0
    w.ammo=config.weapons[w.id].magazine
    w.reload=w.cooldown.fire=w.cooldown.melee=0
    return true
  }
  // Count after all hits, including the activation tick and the final tick.
  finishTick(u){
    this.troubleTicks=u.hp&&(u.stun||u.thermal.isOverheated)?this.troubleTicks+1:0
    this.readyTicks=this.full?this.readyTicks+1:0
    if(!u.hp)this.left=0
    else if(this.left&&!--this.left&&this.training)this.gauge=this.rules.capacity
  }
  wants(u,level){
    if(!this.full)return false
    const r=this.rules
    if(level.id==='easy')return this.readyTicks>=r.easyDelay
    if(level.id==='hard'&&(u.stun||u.thermal.isOverheated))return this.troubleTicks>=level.reaction
    return u.thermal.heat>=r.trigger_heat||u.hp<=u.maxHp*r.trigger_hp_ratio
  }
  snapshot(){
    const {capacity,duration}=this.rules
    return {gauge:this.gauge,full:this.full,left:this.left,capacity,duration}
  }
}
