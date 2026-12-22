import {forge} from './forge.js'
import {raster} from './solid-view.js'
import {animate} from './rig.js'
import {Motion} from './motion.js'
import {directions} from './directions.js'
const size=224
export async function capture(cfg,pause=()=>{}){
 const unit=forge(cfg),paint=raster(unit.root,size),frames=[]
 try{
  const fit=cfg.fit
  const feet=[-1,1].map(k=>({k,lift:0,side:k*(fit.stance??.57)*201.38,forward:-k*32,px:0,py:0}))
  const g={save(){},scale(){},translate(){},rotate(){},restore(){}}
  for(let index=0;index<8;index++){
   await pause(index)
   const bearing=index*Math.PI/4
   animate(g,{fit:()=>fit},1168,{...new Motion(bearing).pose(),feet,index,bearing,t:0,aim:0,recoil:0,solid:unit.update})
   frames.push(paint(1480).slice())
  }
  return frames
 }finally{unit.dispose()}
}
export function delta(a,b){
 let union=0,diff=0
 for(let i=3;i<a.length;i+=4){
  if(a[i]||b[i])union++
  if(!!a[i]!==!!b[i])diff++
 }
 return union?diff/union:0
}
export function auditPanel($,storage,get,slot){
 const save=$('auditSave'),compare=$('auditCompare'),status=$('auditStatus'),grid=$('auditGrid')
 let generation=0
 function reset(){
  generation++;grid.replaceChildren();status.textContent=''
  save.disabled=compare.disabled=false
  $('audit').hidden=!get().photoOnly||!get().fit
 }
 $('garageSlot').addEventListener('change',reset)
 async function run(write){
  const token=++generation,id=slot(),key='turntable-v1-'+id,cfg=get()
  grid.replaceChildren();save.disabled=compare.disabled=true
  try{
   const ref=await storage(null,key)
   if(token!==generation)return
   if(write&&ref&&!confirm(id+'호기의 외형 비교 기준을 덮어쓸까?'))return
   if(!write&&!ref){status.textContent=id+'호기에 비교 기준을 먼저 저장해 줘.';return}
   const now=await capture(cfg,async i=>{
    if(token!==generation)throw Error()
    status.textContent='외형 기록 중 · '+(i+1)+' / 8'
    await new Promise(resolve=>requestAnimationFrame(resolve))
   })
   if(token!==generation)return
   if(write){
    await storage({frames:now},key)
    if(token===generation)status.textContent=id+'호기 기준 저장 완료 · 이 브라우저에만 보관돼.'
    return
   }
   status.textContent=id+'호기 · 왼쪽은 저장 기준, 오른쪽은 현재 모습이야. 수치는 윤곽이 달라진 면적 비율이야.'
   now.forEach((frame,i)=>{
    const old=ref.frames[i],label=document.createElement('p'),cv=document.createElement('canvas')
    label.textContent=directions[i]+' · '+(100*delta(old,frame)).toFixed(1)+'% 변화'
    cv.width=size*2;cv.height=size
    const ctx=cv.getContext('2d')
    ;[old,frame].forEach((data,j)=>ctx.putImageData(new ImageData(data,size,size),size*j,0))
    grid.append(label,cv)
   })
  }catch{if(token===generation)status.textContent='외형을 비교하지 못했어. 저장 공간과 조립 상태를 확인해 줘.'}
  finally{if(token===generation)save.disabled=compare.disabled=false}
 }
 save.onclick=()=>run(true);compare.onclick=()=>run(false)
 return reset
}
