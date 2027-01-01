// 사진 묶음 하나의 수명 동안만 바깥 화면이 보관한다.
export function loadout(){
  let slots={}
  return {
    reset(){slots={}},
    snapshot(){return {...slots}},
    update({slot,item,adjust}){
      if(slot!=='right'&&slot!=='left'&&slot!=='sheath')return
      if(item)slots[slot]=item
      else if(adjust){if(slots[slot])slots[slot]={...slots[slot],adjust}}
      else delete slots[slot]
    }
  }
}
