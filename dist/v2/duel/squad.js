// 출격 구성. 1번, 2번, 예비 로봇의 모습과 성능, 무장을 정하고 기기에 저장한다.
// 로봇 번호의 빈 글자는 기본 기체, same은 1번과 같은 로봇이다.
import {forecast} from '../combat/supply.js'

const key='ironframe-duel-squad'
export const seats=['1번','2번','예비']

// 1번과 같음을 풀어 실제로 나올 세 대를 돌려준다. 예비는 성능을 고르지 않는다.
export function lineup([first,...rest]){
  return [first,...rest].map((seat,i)=>{
    const {robot,frame,weapon}=seat.robot==='same'?first:seat
    return i<2?{robot,frame,weapon}:{robot,weapon}
  })
}
// 출격 전에 알려 줄 문장. 보급이 먼저 떨어지면 예비는 나오지 않는다.
export function outlook(config,line,teamSize){
  const lives=forecast(config,line.slice(0,2).map(r=>r.frame))
  const text=lives.map(({hp,emergency},i)=>seats[i]+' '+(emergency?'응급 ':'')+hp).join(' → ')
  return {count:lives.length,text:'HP '+text+(lives.length<3?'. 예비 로봇은 나오지 않습니다.':'')+(teamSize>1?' 아군이 격파되면 더 일찍 끝날 수 있습니다.':'')}
}
// 지금은 ■, 대기는 □, 격파는 ×, 예비는 세모다. 색 없이 구분한다.
export const marks=(sortie,count)=>seats.slice(0,count).map((_,i)=>i<sortie?'×':i===2?(i===sortie?'▲':'△'):i===sortie?'■':'□').join(' ')

export function saveSquad(squad,store=globalThis.localStorage,now=Date.now()){
  try{store.setItem(key,JSON.stringify({squad,at:now}))}catch{}
}
// 저장한 구성을 지금 있는 로봇과 수치에 맞춘다. 지운 로봇은 1번과 같음이 된다.
// asked는 목록에서 고르고 들어온 로봇이며 1번에 넣는다.
export function loadSquad(cards,asked,frames,weapons,store=globalThis.localStorage){
  let saved
  try{saved=JSON.parse(store.getItem(key))}catch{}
  const ids=cards.map(c=>String(c.id)),recent=ids[0]??''
  const from=Array.isArray(saved?.squad)?saved.squad:[]
  const squad=seats.map((_,i)=>{
    const seat=from[i]??{},known=seat.robot===''||ids.includes(seat.robot)
    return {robot:known?seat.robot:i?'same':recent,
      frame:frames.includes(seat.frame)?seat.frame:'medium_standard',
      weapon:weapons.includes(seat.weapon)?seat.weapon:'standard_rifle'}
  })
  // 구성을 저장한 뒤에 새로 만든 로봇은 1번에 넣는다.
  if(ids.includes(asked))squad[0].robot=asked
  else if(cards.length&&cards[0].made>saved?.at)squad[0].robot=recent
  return squad
}

// 출격할 로봇만 메모리에 둔다. 하나라도 열지 못하면 이전 로봇을 그대로 남긴다.
export class Crew {
  constructor(load,drop){Object.assign(this,{load,drop,ready:new Map()})}
  async gather(ids,progress=()=>{}){
    const fresh=new Map(),unique=[...new Set(ids)]
    for(const [i,id] of unique.entries()){
      if(this.ready.has(id))continue
      progress(i+1,unique.length)
      try{fresh.set(id,await this.load(id))}
      catch(error){
        for(const robot of fresh.values())this.drop(robot)
        error.seat=ids.indexOf(id)
        throw error
      }
    }
    return {robots:ids.map(id=>fresh.get(id)??this.ready.get(id)),fresh,unique}
  }
  // 화면이 새 로봇으로 바뀐 뒤에 부른다.
  settle({fresh,unique}){
    for(const [id,robot] of fresh)this.ready.set(id,robot)
    for(const [id,robot] of this.ready)if(!unique.includes(id)){
      this.ready.delete(id)
      this.drop(robot)
    }
  }
}
