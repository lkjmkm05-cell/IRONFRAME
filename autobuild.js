import {photoFrame} from "./proportions.js"
import {fillEnclosed} from './background.js'
import {sockets,showCrops} from './crop-list.js'
import {centerDetail,sourceFit} from './source-fit.js'
import {sideEdges} from './upper-volume.js'
import {recover} from './recovery.js'
import {maskTools} from './masks.js'
import {detach,proposals} from './equipment.js'
import {types,detect,adapt,roof,paleArmor} from './adaptive.js'
import {topMask,measureTop,frontUp,shoulderBand} from './top.js'
import {fitWide} from './curved.js'
import {forAssembly} from './profile-cut.js'
import {referencePhoto} from './compare.js'
import {labels,groups,paired,accepts,singlePart} from './parts.js'
import {photo} from './scan.js'
import {buildViews} from './multiview.js'
import {locate,partition,proportions} from './reconstruct.js'
import {directions} from './directions.js'
const $=id=>document.getElementById(id)
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
export function autoBuild(registered,apply){
 const dialog=$('autoBuild'),cv=$('guide'),g=cv.getContext('2d'),info=$('scanInfo')
 const mode=$('scanMode'),one=$('onePart'),mount=$('scanSide')
 const names=new Set(),buttons=new Map()
 function button(parent,title,fn){
  const b=document.createElement('button');b.textContent=title;b.onclick=fn;$(parent).append(b);return b
 }
 const labels9=[...directions,'윗면']
 labels9.forEach((label,i)=>button('scanViews',label,null).dataset.view=i)
 for(const [name,label] of Object.entries(labels)){
  one.add(new Option(label,name))
  buttons.set(name,button('partList',label,()=>{if(names.has(name))names.delete(name);else names.add(name);draw()}))
 }
 for(const [label,items] of Object.entries(groups))button('partGroups',label+' 전체',()=>{
  names.clear();items.forEach(n=>names.add(n));draw()
 })
 button('partGroups','해제',()=>{names.clear();draw()})
 const input=$('scanInput'),tabs=[...$('scanViews').children],run=$('assembleNow')
 const colors={head:'#fdda58',chest:'#7cebea',cap:'#a094ff',upper:'#f9bb81',lower:'#5af2ca',fist:'#d3eb9d',core:'#fc9692',belt:'#bbec52',thigh:'#72c6ff',shin:'#bd9df8',foot:'#fcd574',pack:'#04e593',blade:'#ff8061'}
 let topView=null,sources={},index=0,drag=null,seq=0
 function locateScan(p,i){
  const m=locate(p,i)
  if(!i&&!partial())centerDetail(p,m)
  return m
 }
 const snap=$('snapEdges')
 snap.onchange=draw
 const selected=()=>index===8?topView:sources[index]
 let other={}
 const single=()=>mode.value==='single'
 const partial=()=>mode.value!=='all'
 const choices=()=>single()?new Set([one.value]):names
 const side=()=>mount.hidden?0:+mount.value
 const enabled=()=>!input.disabled&&(partial()?choices().size&&Object.keys(sources).length:sources[0]&&topView?.plan)
 let isolated=false
 const kind=$('armorType')
 const type=()=>kind.value==='auto'?(sources[0]?.type||'basic'):kind.value
 const wide=()=>!partial()&&kind.value==='curved'
 const facing=$('topFacing'),clean=$('topClean')
 function updateTop(){
  if(!topView)return
  topView.p=clean.checked?topView.cleaned:topView.original
  try{
   topView.plan=measureTop(topView.p,facing.value==='up')
   topView.error=''
  }catch(e){topView.plan=null;topView.error=e.message}
  draw()
 }
 facing.onchange=clean.onchange=updateTop
 kind.onchange=draw
 mode.onchange=()=>{
  if(index===8)index=0
  if(isolated!==single()){const tmp=sources;sources=other;other=tmp;isolated=single()}
  draw()
 }
 one.onchange=mount.onchange=draw
 const check=$('checkCrops'),crops=$('cropList')
 for(const {key,label} of sockets)if(!['head','chest','cap1','cap-1'].includes(key))$('maskMode').add(new Option(label+' 윤곽 지정','trace-'+key))
 const tools=maskTools(cv,g,draw,pos,selected,type)
 function draw(){
  const entry=selected()
  $('snapLabel').hidden=!entry?.m||single()||wide()||entry.m.side
  $('snapCount').textContent=''
  check.hidden=partial()||!sources[0]
  crops.hidden=true
  $('scanCut').hidden=!entry||index===8||!entry.p.cut
  $('restoreLabel').hidden=$('scanCut').hidden
  $('restorePanel').checked=!!entry?.restore
  if(entry){$('scanThreshold').value=entry.p.t||43;$('cutValue').textContent=entry.p.t||43}
  for(const b of tabs){
   const i=+b.dataset.view
   b.setAttribute('aria-pressed',i===index)
   b.hidden=i===8&&partial()
   b.textContent=((i===8?topView?.plan:sources[i])?'✓ ':'')+labels9[i]
  }
  $('buildType').hidden=partial()
  const missing=[!sources[0]&&'정면',!topView?.plan&&'윗면'].filter(Boolean)
  $('topStatus').textContent=(sources[0]?(types[type()]||'일반형')+' · ':'')+(missing.length?'필수 사진 남음 · '+missing.join(', '):'필수 사진 완료')+' ('+(Object.keys(sources).length+Number(!!topView?.plan))+'/9)'
  $('partPicker').hidden=!partial()
  $('partGroups').hidden=$('partList').hidden=single()
  one.hidden=!single()
  mount.hidden=!partial()||![...choices()].some(n=>paired.has(n))
  $('optional').hidden=partial()
  tools.sync(index===0&&!partial()&&!!entry)
  for(const [name,b] of buttons)b.setAttribute('aria-pressed',names.has(name))
  run.disabled=!enabled()
  run.textContent=partial()?'선택 부품 교체 · '+choices().size+'종':'내 조립기로 만들기'
  $('useSlot').hidden=index===8||single()||!registered(index)
  $('dropView').hidden=cv.hidden=$('guideHelp').hidden=!entry
  $('chooseView').firstChild.nodeValue=labels9[index]+(entry?' 교체':' 선택')
  $('guideHelp').hidden=!entry||single()
  $('topTools').hidden=index!==8||!entry
  if(index===8){
   $('guideHelp').hidden=true
   info.textContent='기체를 위에서 수직으로 찍어 줘. 양쪽 어깨 끝까지 담고 사진 위나 아래로 앞을 향하게 해 줘.'
   if(entry){
    const {p}=entry;cv.width=p.w;cv.height=p.h;g.putImageData(p.raw,0,0)
    const [x,y,w,h]=shoulderBand(p).bounds
    info.textContent=entry.error||('앞쪽 방향과 연두색 측정 범위를 확인해 줘.'+(x<=1||x+w>=p.w-1?' 잘린 어깨 폭은 정면 사진을 기준으로 맞춰.':''))
    g.lineWidth=2;g.strokeStyle='#bafa52'
    for(const [a,b] of [[.09,.31],[.42,.58],[.69,.91]])g.strokeRect(x+a*w,y,(b-a)*w,h)
   }
   return
  }
  const hint=['정면','오른쪽 앞 45°','오른쪽','오른쪽 뒤 45°','후면','왼쪽 뒤 45°','왼쪽','왼쪽 앞 45°'][index]
  info.textContent=single()?labels[one.value]+'만 보이는 단색 배경 사진을 방향별로 넣어 줘. 등록한 사진은 모두 같은 부품에 적용돼.':
   !entry?hint+' 전신 사진을 골라 줘. '+(partial()?'선택한 부품과 등록한 방향만 교체해.':'정면과 윗면은 필수야.'):
   partial()?'색이 표시된 부품만 교체해. 가려진 부품은 인식되지 않을 수 있어.':''
  if(!entry)return
  if(!partial()&&!index&&entry.m?.detail)info.textContent='머리 위 장비를 감지했어. 얼굴이나 가슴이 섞이면 관절 조절 메뉴에서 윤곽을 지정해 줘.'
  if(tools.tool()){tools.overlay();return}
  if(wide()){
   const {p}=entry;cv.width=p.w;cv.height=p.h;g.drawImage(p.c,0,0)
   $('guideHelp').hidden=true
   info.textContent='어깨 장갑을 팔과 분리해. 후면을 넣으면 꼬리와 어깨 안쪽도 조립돼.'
   if(index===0){
    const [x,y,w,h]=p.bounds;g.strokeStyle='#bcfa59';g.lineWidth=2
    for(const a of [0,.584])g.strokeRect(x+a*w,y,.416*w,.38*h)
    tools.overlay()
   }
   return
  }
  const {p}=entry,m=forAssembly(entry.m,sources[0]?.m)
  if(cv.width!==p.w||cv.height!==p.h){cv.width=p.w;cv.height=p.h}
  g.clearRect(0,0,p.w,p.h);g.drawImage(p.c,0,0)
  if(single()||!m)return
  const scale=p.w/(cv.clientWidth||300)
  const filtering=partial(),target=side()
  const grid=partition(p,{...m,snap:snap.checked})
  $('snapCount').textContent=grid.tips?'· 머리 장식 복원':grid.moved?'· 보정 적용됨':''
  g.globalAlpha=.36
  for(let y=0;y<p.h;y+=3){
   let start=0,last=null
   for(let x=0;x<=p.w;x+=1){
    const item=x<p.w?grid.items[grid.owner[y*p.w+x]-1]:null
    const part=item&&(!filtering||accepts(item.name,item.k,names,target))?item.name:null
    if(part!==last){
     if(last){g.fillStyle=colors[last];g.fillRect(start,y,x-start,3)}
     last=part;start=x
    }
   }
  }
  g.globalAlpha=1;g.lineWidth=scale*1.5;g.strokeStyle='#fff';g.fillStyle='#bcfa59'
  g.font='bold '+12*scale+'px sans-serif'
  for(const [k,name] of [['neck','목'],['hip','골반'],['knee','무릎']]){
   const y=m[k]
   g.beginPath();g.moveTo(0,y);g.lineTo(p.w,y);g.stroke()
   g.fillStyle='#0e2226';g.fillRect(0,y-11*scale,39*scale,22*scale)
   g.fillStyle='#bcfa59';g.fillText(name,5*scale,y+4*scale)
  }
  g.beginPath();g.moveTo(m.x,m.neck);g.lineTo(m.x,m.floor);g.stroke()
  for(const [key,x,y] of handles(m)){
   const wrist=key.startsWith('wrist')
   g.fillStyle=wrist?'#ffbf52':'#bcfa59'
   if(wrist){
    const joint=m.wrists[+key.slice(-1)],dx=p.h*.044,dy=dx*(joint.slope||0)
    g.strokeStyle=g.fillStyle;g.beginPath();g.moveTo(joint.x-dx,y-dy);g.lineTo(joint.x+dx,y+dy);g.moveTo(joint.x,y);g.lineTo(x,y);g.stroke()
   }
   g.beginPath();g.arc(x,y,7*scale,0,7);g.fill();g.strokeStyle='#112429';g.stroke()
  }
  tools.overlay()
 }
 function handles(m){
  const pts=['neck','hip','knee'].map(k=>[k,m.x,m[k]])
  if(!m.side)pts.push(['span',m.x+m.span,m.neck+(m.hip-m.neck)*.14])
  m.wrists.forEach(({x,v},i)=>pts.push(['wrist'+i,m.side?clamp(m.x+(m.index===6?-1:1)*.22*(m.floor-m.neck),cv.width*.11,cv.width*.89):x,m.neck+v*(m.hip-m.neck)]))
  return pts
 }
 function pos(e){
  const b=cv.getBoundingClientRect()
  return [(e.clientX-b.left)*cv.width/b.width,(e.clientY-b.top)*cv.height/b.height]
 }
 cv.onpointerdown=e=>{
  if(tools.start(e))return
  if(wide()||!e.isPrimary||single()||!selected()?.m)return
  const [x,y]=pos(e),m=forAssembly(selected().m,sources[0]?.m)
  const dist=a=>Math.hypot(a[1]-x,a[2]-y)
  const point=handles(m).sort((a,b)=>dist(a)-dist(b))[0]
  if(dist(point)>28*cv.width/cv.clientWidth)return
  selected().m=m
  drag=point[0];cv.setPointerCapture(e.pointerId)
 }
 cv.onpointermove=e=>{
  if(tools.move(e))return
  if(!drag||!cv.hasPointerCapture(e.pointerId))return
  const [x,y]=pos(e),{m,p}=selected(),h=p.bounds[3]
  m.adjusted=true
  if(drag==="neck"||drag==="hip")delete m.detail
  if(drag.startsWith('wrist')){
   m.wrists[+drag.slice(-1)].v=clamp((y-m.neck)/(m.hip-m.neck),.64,m.side?1.09:1.13)
  }else if(drag==='span')m.span=clamp(x-m.x,.09*h,.29*h)
  else{
   if(drag==='hip')m.x=clamp(x,0,p.w-1)
   const limits={neck:[p.bounds[1]+.04*h,m.hip-.17*h],hip:[m.neck+.17*h,m.knee-.105*h],knee:[m.hip+.105*h,m.floor-.14*h]}
   m[drag]=clamp(y,...limits[drag])
  }
  draw()
 }
 cv.onlostpointercapture=e=>{tools.end(e);drag=null}
 $('scanThreshold').oninput=e=>$('cutValue').textContent=e.target.value
 $('scanThreshold').onchange=e=>{
  if(index===8||!selected())return
  const {p}=selected(),prev=p.t,prior=p.mask.slice()
  const restore=$('restorePanel').checked
  const update=t=>{p.cut(t);if(restore)fillEnclosed(p.mask,p.raw.data,p.w,p.h);p.bounds=p.refresh();p.t=t}
  try{
   update(+e.target.value)
   if(p.bounds[3]<8)throw Error()
   const m=single()?null:locateScan(p,index)
   p.editedMask=false
   sources[index]={p,m,restore,regions:selected().regions,boxes:selected().boxes,cuts:selected().cuts,type:index===0&&m?(detect(p,m)):null};draw()
  }catch{p.mask.set(prior);p.bounds=p.refresh();p.t=prev;draw();info.textContent='윤곽이 사라져 이전 값으로 되돌렸어.'}
 }
 $('restorePanel').onchange=()=>$('scanThreshold').onchange({target:$('scanThreshold')})
 function install(p){
  const m=locateScan(p,index)
  sources[index]={p,m,type:index===0?(detect(p,m)):null};draw()
 }
 tabs.forEach(b=>b.onclick=()=>{index=+b.dataset.view;draw()})
 $('dropView').onclick=()=>{if(index===8)topView=null;else delete sources[index];draw()}
 $('useSlot').onclick=()=>{try{install(registered(index))}catch(e){info.textContent=e.message}}
 input.onchange=async()=>{
  const file=input.files[0];input.value=''
  if(!file)return
  const url=URL.createObjectURL(file),id=++seq,slot=index
  mode.disabled=input.disabled=run.disabled=true;tabs.forEach(b=>b.disabled=true)
  info.textContent='사진 분석 중…'
  try{
   const im=new Image();im.src=url;await im.decode()
   if(id!==seq||!dialog.open)return
   const p=photo(im,'scan')
   if(slot===8){
    const cleaned=topMask(p)
    clean.checked=true
    facing.value=frontUp(cleaned)?'up':'down'
    topView={original:p,cleaned}
    updateTop();return
   }
   let m=single()?null:locate(p,slot)
   const type=slot===0&&m?(detect(p,m)):null
   if(slot===0&&m&&type!=='long'){
    paleArmor(p)
    recover(p)
    m=locateScan(p,slot)
   }
   if(slot===0&&m&&type==='long'&&!partial())centerDetail(p,m)
   sources[slot]={p,m,type};draw()
  }catch(e){if(id===seq)info.textContent=labels9[slot]+' 사진을 확인해 줘. '+e.message}
  finally{URL.revokeObjectURL(url);if(id===seq){mode.disabled=input.disabled=false;tabs.forEach(b=>b.disabled=false);run.disabled=!enabled()}}
 }
 $('openScan').onclick=()=>{index=0;mode.disabled=input.disabled=false;tabs.forEach(b=>b.disabled=false);dialog.showModal();draw()}
 $('cancelScan').onclick=()=>dialog.close()
 dialog.onclose=()=>{seq++;topView=null;sources={};other={};tools.sync(false);cv.width=cv.height=1;drag=null}
 check.onclick=()=>assemble(true)
 run.onclick=()=>assemble(false)
 function assemble(preview){
  if(input.disabled)return
  if(preview?(partial()||!sources[0]):!enabled())return
  if(preview){index=0;draw()}
  const include=partial()?(name,k)=>accepts(name,k,names,side()):
   name=>(name!=='blade'||$('takeBlade').checked)&&(name!=='pack'||$('takePack').checked)
  let gear={},inputs=sources
  if(!partial()&&$('takeGear').checked){
   const {p,m,boxes,regions}=sources[0]
   const result=detach(p,m,boxes||proposals(p,m,type()),regions)
   if(result.overlap){info.textContent="두 장비의 선택이 겹쳐. 빨간 영역을 한쪽에서 빼 줘.";return}
   if(result.failed.length){info.textContent='정면에서 장비 범위를 다시 그리거나 장비 분리를 꺼 줘.';return}
   gear=result.gear
   inputs={...sources,0:{...sources[0],p:result.p}}
  }
  if(!single()&&!wide())inputs=Object.fromEntries(Object.entries(inputs).map(([id,v])=>[id,{...v,m:{...v.m,snap:snap.checked}}]))
  const {views,issues,fit}=wide()?fitWide(inputs,include):single()?{views:{},issues:[]}:buildViews(inputs,include,partial())
  if(partial()){
   const missing=[]
   for(const [i,{p,m}] of Object.entries(sources)){
    const parts=single()?singlePart(p,one.value,side(),+i):(views[i]||[])
    if(parts.length)views[i]=parts
    for(const name of choices())if(!parts.some(o=>o.name===name))missing.push(directions[i]+' '+labels[name])
   }
   if(!Object.keys(views).length){info.textContent='선택한 부품을 찾지 못했어. 다른 방향이나 부품 단독 사진을 사용해 줘.';return}
   apply(views,null,{index:views[index]?index:+Object.keys(views)[0],side:side(),missing})
   dialog.close();return
  }
  views[0]??=[]
  const frame=adapt(views,fit||proportions(sources[0].m,views[0]),type(),sources[0].p)
  {
   const bad=sourceFit(views,inputs[0],frame,issues,true)
   if(bad){info.textContent='윤곽을 세 점 이상으로 지정하고 부품이 포함되게 해 줘.';return}
  }
  if(preview){
   showCrops(crops,views[0],issues,key=>{
    const mode=$('maskMode')
    mode.value='trace-'+key;mode.onchange()
    cv.scrollIntoView({block:'center'})
   })
   crops.scrollIntoView({block:'nearest'})
   return
  }
  if(!['head','chest','shin'].every(n=>views[0]?.some(item=>item.name===n&&item.shape?.skin))){
   info.textContent='정면의 머리·가슴·종아리를 확인해 줘. 전신은 발끝까지 담고, 상반신만 찍었다면 ‘사진에서 머리·가슴 교체’를 골라 줘.';return
  }

  frame.multi=true
  frame.rigid=true
  frame.join=100
  photoFrame(frame,inputs[0].m,views[0])
  frame.detail=45
  apply(views,{...frame,edges:sideEdges(inputs),plan:{...topView.plan,roof:roof(topView.p,facing.value==='up')}},{full:true,issues,gear,reference:referencePhoto(sources[0])});dialog.close()
 }
}
