// 이미 만든 로봇의 관절을 고치는 기록. 화면이 없어 Node에서 그대로 시험한다.
import {classify} from './fit.js'
import {doubts} from './doubt.js'
import {mend,drop,ordered} from './mend.js'
import {blockers,compact,complete} from '../auto/session.js'

export function corrections(data){
  const {packed}=data,{rig:base,labels:first}=complete(data.rig,data.labels)
  // 손으로 칠한 면은 관절을 옮겨도 칠한 파츠로 남긴다.
  const painted=new Map([...data.manual??[]].map(i=>[i,first[i]])),history=[]
  let pins=base.pins,confirmed=[]
  const edit=next=>{history.push({pins,confirmed});({pins=pins,confirmed=confirmed}=next)}
  const changed=()=>Object.keys(pins).some(k=>pins[k].some((v,i)=>v!==base.pins[k][i]))
  function result(){
    const rig=mend(packed,base,pins,confirmed)
    rig.checked=[...new Set([...base.checked??[],...confirmed])]
    const same=!changed()&&rig.anatomy?.freed?.length===base.anatomy?.freed?.length
    const labels=same?first:classify(packed,rig)
    if(!same)for(const [i,part] of painted)labels[i]=part
    return {rig,labels}
  }
  return {
    base,changed,result,painted,
    get pins(){return pins},
    get canUndo(){return history.length>0},
    doubts:()=>doubts(packed,result().rig),
    // 순서가 뒤집히는 곳이면 옮기지 않고 false를 돌려준다.
    move(key,point){
      const next=drop(packed,base,pins,key,point)
      if(!ordered(next))return false
      edit({pins:next})
      return true
    },
    confirm(key){edit({confirmed:[...confirmed.filter(k=>k!==key),key]})},
    undo(){if(history.length)({pins,confirmed}=history.pop())},
    output(){
      const {rig,labels}=result(),{missing,stride}=blockers(rig,labels)
      if(missing.length||stride)return null
      return {...data,...compact(rig,labels)}
    }
  }
}
