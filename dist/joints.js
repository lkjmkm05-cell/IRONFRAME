import {forge} from './forge.js'
import {raster} from './solid-view.js'
import {animate} from './rig.js'
import {Motion} from './motion.js'
const noop=()=>{},ctx={save:noop,restore:noop,translate:noop,rotate:noop,scale:noop}
export function jointBench(cfg,size=420){
 const fit={...cfg.fit},unit=forge({...cfg,fit}),paint=raster(unit.root,size)
 const model=()=>{};model.fit=()=>fit
 const feet=[-1,1].map(k=>({k,lift:0,side:k*105,forward:0,px:0,py:0}))
 function draw(action,t,bearing,clearance){
  fit.clearance=clearance
  const phase=t*2*Math.PI,walking=action==='walk'
  const stride=walking?feet.map(f=>({...f,side:f.k*(fit.stance??.57)*201.38,
   forward:f.k*Math.cos(phase)*.21*(fit.leg??530),lift:Math.max(0,-f.k*Math.sin(phase))*61})):feet
  const pose=walking?{phase,pace:.68}:{[action]:t}
  animate(ctx,model,1168,{...new Motion(bearing).pose(),feet:stride,index:1,bearing,t:0,aim:0,recoil:0,...pose,solid:unit.update})
  const reach=Object.values(cfg.gear||{}).reduce((r,g)=>Math.max(r,g.size*.5+g.lift),0)
  return paint(Math.max(1530,2*(reach+335)))
 }
 return {draw,dispose:unit.dispose}
}
export function jointLab(read,apply){
 const $=id=>document.getElementById(id),dialog=$('jointLab'),canvas=$('jointCanvas'),mode=$('jointMode')
 const phase=$('jointPhase'),yaw=$('jointYaw'),gap=$('jointGap')
 let cache,frame
 function refresh(){
  for(const input of [phase,yaw,gap])$(input.id+'Out').textContent=input.value+(input===yaw?'°':'%')
  if(frame)return
  frame=requestAnimationFrame(()=>{
   frame=0
   if(!dialog.open)return
   cache??=jointBench(read(),canvas.width)
   const pixels=cache.draw(mode.value,phase.value/100,yaw.value*Math.PI/180,+gap.value)
   canvas.getContext('2d').putImageData(new ImageData(pixels,canvas.width,canvas.height),0,0)
  })
 }
 phase.oninput=yaw.oninput=gap.oninput=refresh
 mode.onchange=()=>{phase.value=({walk:25,dash:100,kick:49,attack:48,guard:100,aim:100,slash:48})[mode.value];refresh()}
 $('jointOpen').onclick=()=>{
  gap.value=read().fit.clearance??100;yaw.value=65;dialog.showModal();mode.onchange()
 }
 $('jointReset').onclick=()=>{gap.value=100;refresh()}
 $('jointCancel').onclick=()=>dialog.close()
 $('jointSave').onclick=()=>{dialog.close();apply(+gap.value)}
 dialog.onclose=()=>{cache?.dispose();cache=null}
}
