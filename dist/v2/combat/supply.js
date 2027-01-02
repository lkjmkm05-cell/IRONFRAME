// Even slots belong to the player team. Odd slots belong to the opponent.
// Freeze the economy for the match, including each pilot's original cost.
export class Supply {
  constructor(config,frames){
    const pool=config.ext.supply.team_supply_pool
    this.pool=pool
    this.remaining=[pool,pool]
    this.roster=frames.map(id=>{
      const frame=config.frames[id]
      if(!frame||frame.is_emergency_mode)throw new RangeError('Invalid starting frame '+id)
      return {id,cost:frame.supply_weight}
    })
  }
  settle(dead){
    for(const i of dead)this.remaining[i%2]-=this.roster[i].cost
    const [ours,theirs]=this.remaining
    if(ours<=0)return theirs<=0?'draw':'loss'
    return theirs<=0?'win':null
  }
  spawn(config,i){
    const {id,cost}=this.roster[i]
    const hp=config.frames[id].max_hp
    if(this.remaining[i%2]>=cost)return {frame:id,hp}
    const emergency=config.balance.frames.find(f=>f.is_emergency_mode)
    return {frame:emergency.id,hp:Math.max(1,Math.floor(hp*config.ext.supply.stripped_hp_ratio))}
  }
  display(){return this.remaining.map(n=>Math.max(0,n))}
}
