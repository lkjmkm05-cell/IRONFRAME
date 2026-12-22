import {editRegion,mounts} from './region.js'
import {boxOf,stroke} from './recovery.js'
import {proposals} from './equipment.js'
const $=id=>document.getElementById(id)
export function maskTools(cv,g,draw,pos,selected,type){
 const mode=$('maskMode'),take=$('takeGear'),undo=$('maskUndo'),clear=$('clearGear')
 const mount=$('regionMount'),action=$('regionAction'),tol=$('regionTol')
 mount.onchange=action.onchange=()=>{op=null;draw()}
 tol.oninput=()=>$('regionVal').textContent=tol.value
 let current,active=false,op
 const precise=()=>Object.keys(current?.regions||{}).length>0
 function replaceRegions(next){
  const entry=current,prev=entry.regions
  save(()=>entry.regions=prev);entry.regions=next
 }
 function boxes(){
  const entry=selected()
  if(!active||!take.checked||!entry||precise())return {}
  return entry.boxes||proposals(entry.p,entry.m,type())
 }
 const tool=()=>active&&mode.value&&mode.value!=='joints'?mode.value:''
 const save=fn=>{
  const stack=current.undo??=[]
  stack.push(fn);if(stack.length>12)stack.shift()
 }
 const change=(key,b)=>{
  const entry=current,prev=entry.boxes
  save(()=>entry.boxes=prev);entry.boxes={...boxes(),[key]:b}
  if(key.startsWith('cap'))delete entry.boxes[key.replace('cap','wing')]
 }
 function trace(points){
  const entry=current,prev=entry.cuts,key=tool().slice(6)
  save(()=>entry.cuts=prev)
  entry.cuts={...prev,[key]:points}
 }
 clear.onclick=()=>{if(tool()==='region'){const next={...current.regions};delete next[mount.value];replaceRegions(next)}else if(tool().startsWith('trace-'))trace(null);else change(tool(),null);draw()}
 undo.onclick=()=>{current.undo?.pop()?.();current.p.bounds=current.p.refresh();draw()}
 mode.onchange=()=>{if(mode.value.startsWith('cap')||mode.value==='region')take.checked=true;draw()}
 take.onchange=()=>{if(!take.checked&&(mode.value.startsWith('cap')||mode.value==='region'))mode.value='joints';draw()}
 function sync(on){
  active=on
  if(current!==selected()||!on){current=on?selected():null;mode.value='joints';op=null}
  $('maskBar').hidden=!on
  $('gearChoice').hidden=!on
  $('regionBar').hidden=tool()!=='region'
  if(!on)return
  for(const option of mode.options||[])if(option.value?.startsWith('cap'))option.disabled=precise()
  if(precise()&&mode.value.startsWith('cap'))mode.value='joints'
  undo.disabled=!current.undo?.length
  clear.hidden=tool()!=='region'&&!tool().startsWith('cap')&&!tool().startsWith('trace-')
  $('maskWidth').hidden=!['erase','paint'].includes(tool())&&!(tool()==='region'&&action.value!=='grow')
  $('regionLevel').hidden=action.value!=='grow'
 }
 function overlay(){
  if(!active)return
  const {p}=current
  if(tool()){
   cv.width=p.w;cv.height=p.h
   g.putImageData(p.raw,0,0)
   g.fillStyle='#00141a';g.globalAlpha=.75;g.fillRect(0,0,p.w,p.h);g.globalAlpha=1;g.drawImage(p.c,0,0)
   $('guideHelp').hidden=true
   $('scanInfo').textContent=tool().startsWith('cap')?'장비를 감싸도록 대각선으로 드래그해 줘. 사각형 안은 본체에서 분리돼.':'사진을 문질러 윤곽을 고쳐 줘. 완료 후 관절 모드에서 확인해.'
  }
  const scale=p.w/(cv.clientWidth||300)
  if(take.checked&&(precise()||tool()==='region')){
   const all={...current.regions}
   if(op?.region)all[op.slot]=op.region.bits
   const selected=mount.value,seen=current.overlayBits??=new Uint8Array(p.mask.length)
   seen.fill(0)
   for(const [key,bits] of Object.entries(all)){
    for(let i=0;i<bits.length;i++)if(bits[i]&&p.mask[i])seen[i]=seen[i]?3:key===selected?1:2
   }
   for(let j=0;j<seen.length;){
    if(!seen[j]){j++;continue}
    const start=j,color=seen[j++]
    while(j%p.w&&seen[j]===color)j++
    g.fillStyle=['','#bcfa5999','#39c6ffaa','#ff433edd'][color]
    g.fillRect(start%p.w,start/p.w|0,j-start,1)
   }
   if(tool()==='region'){
    $('regionSummary').textContent=Object.keys(all).map(k=>mounts[k]).join(' · ')||'선택한 장비 없음'
    $('scanInfo').textContent=seen.includes(3)?'빨간 영역이 겹쳐. 브러시로 한쪽에서 빼 줘.':action.value==='grow'?'장비를 누르면 색이 이어진 부분이 연두색으로 추가돼. 너무 넓으면 실행 취소 후 범위를 낮춰 줘.':'연두색은 선택한 장비, 파란색은 다른 장비야. 문질러 경계를 고쳐 줘.'
    return
   }
  }
  if(tool().startsWith('trace-')){
   const pts=current.cuts?.[tool().slice(6)]||[]
   $('scanInfo').textContent='외곽을 따라 세 곳 이상 눌러 줘. 마지막 점은 자동으로 연결돼. 도구를 바꿔도 유지돼. ('+pts.length+'점)'
   g.strokeStyle=g.fillStyle='#bcfa59';g.lineWidth=1.3*scale
   g.beginPath()
   pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))
   if(pts.length>2)g.lineTo(...pts[0])
   g.stroke()
   for(const [x,y] of pts)g.fillRect(x-2*scale,y-2*scale,4*scale,4*scale)
   return
  }
  for(const [key,b] of Object.entries({...boxes(),...(op?.box?{[op.key]:op.box}:{})})){
   if(!b)continue
   g.lineWidth=scale*1.6;g.strokeStyle=!key.endsWith('-1')?'#5de1ff':'#ffb65c'
   g.strokeRect(...b);g.fillStyle=g.strokeStyle;g.font='bold '+12*scale+'px sans-serif'
   g.fillText(mounts[key],b[0]+3,b[1]+14*scale)
  }
 }
 function start(e){
  if(!tool()||!e.isPrimary)return false
  const at=pos(e),key=tool(),p=current.p
  if(key==='region'){
   const slot=mount.value,region=editRegion(current,slot,at,action.value,(+$('maskWidth').value||8)*p.w/(cv.clientWidth||300),+tol.value)
   if(action.value==='grow'){replaceRegions(region.finish());draw();return true}
   op={key,slot,region,id:e.pointerId}
   cv.setPointerCapture(e.pointerId);move(e);return true
  }
  if(key.startsWith('trace-')){
   trace([...(current.cuts?.[key.slice(6)]||[]),at]);draw();return true
  }
  op={key,at,id:e.pointerId}
  if(key.startsWith('cap'))op.box=boxOf(at,at,p)
  else op.stroke=stroke(p,Math.max(1,(+$('maskWidth').value||9)*p.w/(cv.clientWidth||300)),+(key==='paint'))
  cv.setPointerCapture(e.pointerId);move(e);return true
 }
 function move(e){
  if(!op||op.id!==e.pointerId)return false
  const at=pos(e),p=current.p
  if(op.region)op.region.move(at)
  else if(op.stroke){op.stroke.move(...at);p.refresh()}
  else op.box=boxOf(op.at,at,p)
  overlay();return true
 }
 function end(e){
  if(!op||op.id!==e.pointerId)return
  const p=current.p,cancel=e.type==='pointercancel'
  if(op.region){if(!cancel)replaceRegions(op.region.finish())}
  else if(op.stroke){
   const rollback=op.stroke.finish()
   p.bounds=p.refresh()
   if(cancel||p.bounds[2]<12||p.bounds[3]<60){rollback();p.bounds=p.refresh()}
   else {const prev=p.editedMask;p.editedMask=true;save(()=>{rollback();p.editedMask=prev})}
  }else if(!cancel&&op.box[2]>5&&op.box[3]>5)change(op.key,op.box)
  op=null;draw()
 }
 cv.onpointerup=cv.onpointercancel=end
 return {sync,overlay,start,move,end,boxes,tool}
}
