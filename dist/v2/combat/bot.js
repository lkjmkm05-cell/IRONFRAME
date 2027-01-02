import {diff,length} from './ballistics.js'

// Read only the pre-tick state. Commands go through the player's input rules.
export function practiceCommand(core,i){
  const u=core.units[i],enemy=core.units[u.target]
  const v=diff(enemy.mover,u.mover),r=length(v)
  const forward=r>72?1:r<32?-.5:0
  const side=Math.floor((core.time+i*45)/120)%2?-.48:.48
  const norm=Math.hypot(v.x,v.z)||1
  const move={x:(forward*v.x-side*v.z)/norm,z:(forward*v.z+side*v.x)/norm}
  const phase=(core.time+i*17)%90
  if(u.stun||u.down||u.thermal.isOverheated)return move
  if(u.weapon.chained&&!enemy.guarded){
    move.pressed=['melee']
    return move
  }
  if(r>115&&u.thermal.heat<55){
    move.boost=true
    if(u.thermal.free)move.pressed=['boost']
  }else if(!enemy.guarded&&phase%45===0){
    move.pressed=[r<24?'melee':'fire']
  }else if(phase===23&&u.thermal.heat<60&&core.shots.some(b=>b.target===i&&length(diff(b.p,u.mover))<32)){
    move.pressed=['step']
  }
  return move
}
