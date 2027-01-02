// Heat and action state of one unit. Positions live in movement.js.
// tick() is one sixtieth of a second; start and hit methods act at once.
import {TICK_RATE} from './config.js'

const EPS=1e-9 // Repeated sums such as 14/60 must still reach 80 and 100.

export class ThermalUnit {
  constructor(config,frame='medium_standard'){
    this.config=config
    this.frameId=frame
    this.heat=0
    this.state='WalkIdle'
    this.age=0              // ticks spent in the current state
    this.stateTicks=0       // ticks left in a timed state
    this.homingCutTicks=0
    this.coolDelay=0
    this.airborne=false
    this.drain=0
  }
  get frame(){return this.config.frames[this.frameId]}
  get maxHeat(){return this.config.balance.thermal_system.max_heat}
  get isOverheated(){return this.state==='OverheatShutdown'}
  // The upper bound is thermal_system.max_heat. redline_system.max_heat is 99
  // and would leave a gap in which a unit is neither redlined nor shut down.
  get isRedline(){return !this.isOverheated&&this.heat>=this.config.balance.redline_system.min_heat-EPS&&this.heat<this.maxHeat}
  get isGuarding(){return this.state==='ShieldGuard'&&this.age>=this.config.ticks.guardDeploy}
  get dashing(){return this.state==='BoostDash'&&this.age>this.config.ticks.dashStartup}
  get free(){return this.state==='WalkIdle'||this.state==='Airborne'}

  enter(state,ticks=0){this.state=state;this.age=0;this.stateTicks=ticks}
  rest(){this.enter(this.airborne?'Airborne':'WalkIdle')}

  // Awakening discounts actions only. Guard and redline hits keep their own scale.
  addHeat(raw,source){
    if(this.isOverheated||raw<=0)return
    const scale={action:this.frame.heat_gain_mult,guard:this.frame.guard_heat_mult,redline_hit:1}[source]
    if(scale===undefined)throw Error('unknown heat source '+source)
    this.heat+=raw*scale*(source==='action'&&this.awaken?.left?this.awaken.rules.action_heat_mult:1)
    this.coolDelay=this.config.ticks.groundCoolDelay
    if(this.heat>=this.maxHeat-EPS){
      this.heat=this.maxHeat
      this.homingCutTicks=0
      this.enter('OverheatShutdown',this.config.ticks.overheat)
    }
  }
  // Start methods return false when refused. An accepted action may still
  // overheat the unit instead of moving it.
  // attacking adds the cancel cost of breaking off a shot or a lunge.
  startDash(attacking=false){
    if(!this.free&&this.state!=='AerialAscent'&&this.state!=='ShieldGuard')return false
    const heat=this.config.balance.thermal_system
    this.addHeat(heat.boost_dash.ignition_heat+(attacking?heat.cancel_extra_heat:0),'action')
    if(!this.isOverheated)this.enter('BoostDash')
    return true
  }
  startStep(attacking=false){
    const dashing=this.state==='BoostDash',cancel=dashing||attacking
    if(!this.free&&!dashing&&this.state!=='AerialAscent'&&this.state!=='ShieldGuard')return false
    const heat=this.config.balance.thermal_system
    this.addHeat(heat.chaff_step.heat_cost+(cancel?heat.cancel_extra_heat:0),'action')
    if(!this.isOverheated){
      this.enter('ChaffStep',this.config.ticks.chaffStep)
      this.homingCutTicks=this.config.ticks.homingCut
    }
    return true
  }
  startAscent(){
    if(!this.free&&this.state!=='ShieldGuard')return false
    this.airborne=true
    this.enter('AerialAscent')
    return true
  }
  startGuard(){
    if(!this.free&&this.state!=='AerialAscent')return false
    this.enter('ShieldGuard')
    return true
  }
  // Ends actions whose button is no longer held.
  release({boost=false,guard=false}={}){
    const {dashStartup,dashMinActive}=this.config.ticks
    if(this.state==='BoostDash'&&(!boost||guard)&&this.age>=dashStartup+dashMinActive||
      this.state==='AerialAscent'&&!boost||
      this.state==='ShieldGuard'&&!guard)this.rest()
  }
  triggerLanding(){
    this.airborne=false
    if(this.isOverheated)return
    if(this.heat<=0)return this.rest()
    const {normal,redline}=this.frame.landingTicks
    this.enter('LandingVent',this.isRedline?redline:normal)
    // Subtracting a share each tick keeps heat from hits taken meanwhile.
    this.drain=this.heat/this.stateTicks
  }
  // A knocked down unit meets the ground without venting.
  touchDown(){
    this.airborne=false
    if(!this.isOverheated)this.rest()
  }
  // guardHeat is the raw heat of this hit when it lands on a raised shield.
  receiveHit(guardHeat=0){
    if(this.isGuarding)this.addHeat(guardHeat,'guard')
    else if(this.isRedline)this.addHeat(this.config.balance.redline_system.extra_heat_on_hit_received,'redline_hit')
  }
  tick(){
    const heat=this.config.balance.thermal_system
    this.age++
    if(this.homingCutTicks)this.homingCutTicks--
    if(this.coolDelay)this.coolDelay--
    switch(this.state){
      case 'WalkIdle':if(!this.coolDelay)this.cool(heat.cooling.ground_passive_cool_per_sec/TICK_RATE);break
      case 'Airborne':if(!this.coolDelay)this.cool(heat.cooling.air_passive_cool_per_sec/TICK_RATE);break
      case 'BoostDash':if(this.dashing)this.addHeat(heat.boost_dash.sustain_heat_per_sec/TICK_RATE,'action');break
      case 'AerialAscent':this.addHeat(heat.aerial_ascent_heat_per_sec/TICK_RATE,'action');break
      case 'ShieldGuard':if(this.age>this.config.ticks.guardDeploy)this.addHeat(heat.shield_guard.sustain_heat_per_sec/TICK_RATE,'guard');break
      case 'LandingVent':this.cool(this.drain);if(!--this.stateTicks)this.rest();break
      case 'ChaffStep':if(!--this.stateTicks)this.rest();break
      case 'OverheatShutdown':if(!--this.stateTicks){this.heat=0;this.rest()}break
    }
  }
  cool(amount){
    this.heat-=amount
    if(this.heat<EPS)this.heat=0
  }
}
