// The match supplies the team of each seat. A null frame has no reserve.
// Freeze the economy for the match, including each pilot's original cost.
// A pilot is one frame, or the frames of a first and a second robot. Later lives
// belong to the reserve, which follows the weaker of the two.
export class Supply {
  constructor(config,frames,teams=frames.map((_,i)=>i%2)){
    this.teams=teams
    const pool=config.ext.supply.team_supply_pool
    this.pool=pool
    this.remaining=[pool,pool]
    this.roster=frames.map((pilot,i)=>{
      if(pilot===null){
        this.remaining[this.teams[i]]=null
        return null
      }
      const line=[].concat(pilot).map(id=>{
        const frame=config.frames[id]
        if(!frame||frame.is_emergency_mode)throw new RangeError('Invalid starting frame '+id)
        return {id,cost:frame.supply_weight,hp:frame.max_hp}
      })
      const [first,second=first]=line
      return {lives:[first,second,second.hp<first.hp?second:first],at:0}
    })
  }
  life(i){
    const {lives,at}=this.roster[i]
    return lives[Math.min(at,2)]
  }
  settle(dead){
    const out=[false,false]
    for(const i of dead){
      const team=this.teams[i]
      if(!this.roster[i]){out[team]=true;continue}
      this.remaining[team]-=this.life(i).cost
      this.roster[i].at++
    }
    this.remaining.forEach((n,i)=>{if(n!==null&&n<=0)out[i]=true})
    return out[0]?out[1]?'draw':'loss':out[1]?'win':null
  }
  spawn(config,i){
    const {id,cost}=this.life(i)
    const hp=config.frames[id].max_hp
    if(this.remaining[this.teams[i]]>=cost)return {frame:id,hp}
    const emergency=config.balance.frames.find(f=>f.is_emergency_mode)
    return {frame:emergency.id,hp:Math.max(1,Math.floor(hp*config.ext.supply.stripped_hp_ratio))}
  }
  display(){return this.remaining.map(n=>n===null?null:Math.max(0,n))}
}
// The lives one pilot gets while no teammate is lost.
export function forecast(config,frames){
  const supply=new Supply(config,[frames]),lives=[]
  do{
    const {frame,hp}=supply.spawn(config,0)
    lives.push({hp,emergency:!!config.frames[frame].is_emergency_mode})
  }while(!supply.settle([0]))
  return lives
}
