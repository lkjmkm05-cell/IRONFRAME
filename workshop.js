import {measuredWidth} from "./proportions.js"
import {auditPanel} from "./audit.js"
import {chainEditor} from './chain-editor.js'
import {registerViews} from './registration.js'
import {coverage,captured} from './upload.js'
import {photographed} from './photo-policy.js'
import {jointLab} from './joints.js'
import {inspection} from './inspect.js'
import {equipment} from './equipment.js'
import {styles} from './curved.js'
import {bindTemplate} from './portrait-ui.js'
import {surface} from './surface.js'
import {frameArtwork} from './frame.js'
import {patchParts} from './parts.js'
import {locate,reflect} from './reconstruct.js'
import {separate,pickRegion} from './separate.js'
import {directions,setShape,atView,projection,prepare,suggestRegion,panels} from './directions.js'
import {outline,brush,trace,plate,legRegions} from './contour.js'
import {photo} from './scan.js'
import {sample} from './sample.js'
const $=id=>document.getElementById(id)
const slots={
 head:['머리',-104,-68,208,232],chest:['가슴',-122,-8,244,232],
 cap:['어깨',-76,-80,152,169],upper:['위팔',-43,-32,86,205],lower:['아래팔',-54,-33,108,201],
 fist:['손',-47,-25,94,120],core:['복부',-70,-48,140,175],belt:['허리',-143,-22,286,233],
 thigh:['허벅지',-57,-46,114,338],shin:['종아리',-79,-45,158,326],foot:['발',-149,-38,210,133],
 pack:['백팩',-218,-333,633,510],blade:['검',-32,-106,64,553]
}
const pair=['cap','upper','lower','fist','thigh','shin','foot','blade']
const extras=['pack','blade','cap']
const defaults={series:'iris',color:null,w:100,h:100,depth:100,x:0,y:0,texture:null,shape:null,views:null}
const settings=[['w','너비',75,140],['h','높이',85,120],['depth','두께',55,165],['x','좌우',-32,32],['y','상하',-30,30]]
const toHex=rgb=>'#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('')
export function tones(data){
 const bins=new Map()
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]<100)continue
  const [r,g,b]=data.subarray(i,i+3),key=(r>>5)*64+(g>>5)*8+(b>>5)
  const a=bins.get(key)||[0,0,0,0];a[0]+=r;a[1]+=g;a[2]+=b;a[3]++;bins.set(key,a)
 }
 const out=[]
 for(const a of [...bins.values()].sort((a,b)=>b[3]-a[3])){
  const rgb=a.slice(0,3).map(v=>Math.round(v/a[3]))
  if(out.every(row=>Math.hypot(...row.map((v,i)=>v-rgb[i]))>63))out.push(rgb)
  if(out.length===6)break
 }
 return out.map(toHex)
}
// Cache only modified parts. Keep the original sprite's silhouette and lighting.
function finish(draw,slot,opt,view){
 if(!opt.color&&(!opt.texture||view>1))return draw
 const [,x,y,w,h]=slots[slot],pad=30,c=document.createElement('canvas')
 c.width=w+pad*2;c.height=h+pad*2
 const g=c.getContext('2d');g.translate(pad-x,pad-y);draw(g)
 const im=g.getImageData(0,0,c.width,c.height),d=im.data
 if(opt.color){
  const color=[1,3,5].map(i=>parseInt(opt.color.slice(i,i+2),16))
  for(let i=0;i<d.length;i+=4){
   if(!d[i+3])continue
   const l=(d[i]*.3+d[i+1]*.55+d[i+2]*.15)/255
   if(l<.13)continue
   for(let j=0;j<3;j++)d[i+j]=color[j]*(.29+l*.81)+Math.max(0,l-.78)*230
  }
  g.putImageData(im,0,0)
 }
 if(opt.texture&&view<2){
  const temp=document.createElement('canvas'),t=opt.texture
  temp.width=t.width;temp.height=t.height;temp.getContext('2d').putImageData(t,0,0)
  g.globalCompositeOperation='source-atop';g.globalAlpha=view===0?.84:.47
  g.drawImage(temp,x,y,w,h)
 }
 return ctx=>ctx.drawImage(c,x-pad,y-pad)
}
export function builder(iris,red,read){
 const cache=new Map(),models=[]
 return index=>{
  if(models[index])return models[index]
  const base=iris(index),parts={},view=Math.min(index,8-index)
  for(const name of Object.keys(slots))parts[name]=(ctx,k)=>{
   const opt=read(name,k)
   if(opt.series==='off')return
   const {shape,exact,reverse}=projection(opt,index)
   const draw=(!shape&&opt.series==='red'?red(index):base).parts[name]
   const key=name+k
   if(cache.get(key)?.opt!==opt)cache.set(key,{opt,map:new Map()})
   const map=cache.get(key).map
   const cacheKey=shape?index:draw
   if(!map.has(cacheKey)){
    const flip=pair.includes(name)&&!['cap','fist'].includes(name)?k*(base.reverse?-1:1):1
    const orientation=exact?(reverse?-1:1)*(['cap','fist'].includes(name)?k*(base.reverse?-1:1):1):flip
    map.set(cacheKey,shape?plate(slots[name],shape,view,opt.color,orientation,exact):finish(draw,name,opt,view))
   }
   ctx.save()
   ctx.translate(opt.x,opt.y+(name==='head'&&!shape&&opt.series==='red'?34:0))
   ctx.scale(opt.w/100,opt.h/100);map.get(cacheKey)(ctx);ctx.restore()
  }
  parts.armature=true
  return models[index]={...base,parts}
 }
}
export function workshop({irisRig,redRig,storage,activate,registered}){
 let index=0,config={},history=[],last='',dirty=false
 const resetAudit=auditPanel($,storage,()=>config,()=>slot())
 const value=()=> $('piece').value
 const keys=()=>!pair.includes(value())?[value()]:$('mountSide').value?[value()+$('mountSide').value]:[value()+'-1',value()+'1']
 const get=()=>config[keys()[0]]||defaults
 const notify=t=>$('feedback').textContent=t
 function snapshot(token){
  if(!token||token!==last){history.push(config);if(history.length>10)history.shift()}
  last=token||'';config={...config};dirty=true
 }
 function change(patch,token){
  snapshot(token)
  for(const key of keys())config[key]={...(config[key]||defaults),...patch}
  show();notify('변경됨 · 훈련에 바로 반영돼.')
 }
 const buttons=directions.map((label,i)=>{
  const b=document.createElement('button')
  b.textContent=label;b.onclick=()=>activate(i)
  $('armorViews').append(b);return b
 })
 function displayViews(){
  const attached=buttons.map((b,i)=>{
   const used=keys().some(k=>atView(config[k]||defaults,i))
   b.classList.toggle('connected',used);b.setAttribute('aria-pressed',i===index)
   return used
  })
  $('viewCount').textContent=slots[value()][0]+' · '+attached.filter(Boolean).length+' / 8'
  $('outlineState').hidden=!attached[index]
  $('outlineState').firstElementChild.textContent=directions[index]+' 윤곽 장착 중'
  $('decal').textContent=directions[index]+' 사진으로 부품 만들기'
  $('removeTex').hidden=index!==0
 }
 function review(){
  const panel=$('reviewParts'),row=panel.lastElementChild
  row.replaceChildren()
  const missing=config.photoOnly?coverage(config).missing:[]
  const pending=(config.review||[]).filter(o=>o.i||!missing.some(m=>m.name===o.name&&m.k===o.k))
  for(const {i,name,k,empty} of [...missing.map(m=>({...m,i:0,empty:true})),...pending]){
   const b=document.createElement('button')
   b.textContent=(empty?'미검출':directions[i])+' · '+(k===1?'왼쪽 ':k===-1?'오른쪽 ':'')+slots[name][0]
   b.onclick=()=>{
    $('piece').value=name;$('mountSide').value=k?String(k):''
    last='';activate(i);show()
    notify(empty?'사진으로 부품 만들기에서 해당 부품을 지정하거나 반대편을 직접 복사해 줘.':'확대해서 확인해 줘. 사진으로 부품 만들기에서 이 부분만 다시 선택할 수 있어.')
   }
   row.append(b)
  }
  panel.hidden=!row.childElementCount
 }
 const fields=[['detail','패널 선 강조',0,100],['join','상체 연결 보정',0,100],['fidelity','원본 장갑 폭',0,100],['seams','관절 여백',0,100],['clearance','장갑 간격',0,150],['headSize','머리 크기',65,145],['projection','가슴 돌출',85,160],['elbow','팔꿈치 %',32,68],['knee','무릎 %',32,68],['span','어깨 폭',105,215],['shoulder','어깨 높이',-45,50],['arm','팔 길이',100,205],['leg','다리 길이',450,620],['pelvis','골반 폭',54,118]]
 for(const [key,label,min,max] of fields){
  const row=document.createElement('div')
  row.innerHTML='<span>'+label+'</span><input type="range" aria-label="'+label+'" id="fit-'+key+'" min="'+min+'" max="'+max+'"><output id="fval-'+key+'"></output>'
  $('skeletonFit').append(row)
  const el=$('fit-'+key)
  el.oninput=()=>{
   const original=config.measured||config.fit
   snapshot('frame-'+key);config.measured=original
   resetAudit()
   config.fit={...config.fit,[key]:+el.value/(['knee','elbow'].includes(key)?100:1)}
   if(key==='leg')config.fit.torso=890-config.fit.leg
   $('fval-'+key).textContent=el.value
  }
  el.onchange=()=>{last='';activate(index)}
 }
 $('multiFit').onchange=()=>{
  if(!config.photoOnly||!config.fit)return
  snapshot();config.measured??=config.fit
  config.fit={...config.fit,multi:$('multiFit').checked}
  config.solid=true;activate(index);show()
 }
 $('limbLock').onchange=()=>{
  if(!config.photoOnly||!config.fit)return
  snapshot();config.measured??=config.fit
  config.fit={...config.fit,rigid:$('limbLock').checked}
  activate(index);show()
 }
 $('fitReset').onclick=()=>{
  if(!config.measured)return
  snapshot();config.fit=config.measured;activate(index);show()
 }
 jointLab(()=>config,clearance=>{
  snapshot();config.fit={...config.fit,clearance};config.solid=true
  activate(index);show();notify('장갑 간격을 적용했어. 조립 저장으로 보관해 줘.')
 })
 inspection(()=>config,volume=>{
  snapshot();config.fit={...config.fit,volume};config.solid=true
  activate(index);show();notify('입체 조정을 반영했어. 조립 저장으로 보관해 줘.')
 })
 const refreshChains=chainEditor(()=>config,(links,token,remove)=>{
  snapshot(token);config.links=links;config.solid=true
  if(remove){config.gear={...config.gear};delete config.gear[remove];refreshGear()}
  $('meshSwitch').setAttribute('aria-pressed','true')
  $('meshSwitch').textContent='사진 장갑 3D · 켜짐'
  if(!token)activate(index)
 },notify)
 const refreshGear=equipment(()=>config,(key,item,token)=>{
  snapshot(token);config.gear={...config.gear}
  if(item)config.gear[key]=item
  else delete config.gear[key]
  config.solid=true;show();if(!token)activate(index)
 },notify)
 const sibling=()=>value()+(-Number($('mountSide').value))
 function finishCheck(){
  config.review=(config.review||[]).filter(o=>o.name!==value()||o.i!==index||o.k&&$('mountSide').value&&o.k!==+$('mountSide').value)
  show();activate(index)
 }
 $('resolved').onclick=()=>{snapshot();finishCheck()}
 $('copyPlate').onclick=()=>{
  const source=config[sibling()]
  if(!source?.shape)return
  snapshot()
  config[keys()[0]]={...source,x:-(source.x||0),views:Object.fromEntries(Object.entries(source.views||{}).map(([i,v])=>[8-i,reflect(v)]))}
  finishCheck();notify('반대쪽 장갑을 복사했어. 실행 취소로 되돌릴 수 있어.')
 }
 const form=$('partForm')
 form.onchange=()=>{change({form:form.value});if(config.fit){config.solid=true;activate(index);show()}}
 function show(){
  resetAudit()
  $('volumeOpen').hidden=!config.fit||!(config.head?.shape?.skin||config.chest?.shape?.skin)
  $('jointOpen').hidden=$('sizing').hidden=$('meshSwitch').hidden=!config.fit
  $('meshSwitch').setAttribute('aria-pressed',!!config.solid)
  $('meshSwitch').textContent=(Object.values(config).some(o=>o?.shape?.skin)?'사진 장갑 3D':'입체 장갑 3D')+(config.solid?' · 켜짐':' · 꺼짐')
  $('multiRow').hidden=$('multiHint').hidden=!config.photoOnly
  $('multiFit').checked=!!config.fit?.multi
  if(config.photoOnly){
   const direct=new Set()
   let count=0
   for(const [id,opt] of Object.entries(config)){
    if(!opt?.views||opt.series==='off'||!captured(opt.shape))continue
    const used=registerViews(id.replace(/-?1$/,''),opt).filter(a=>a.i!==4&&captured(opt.views[a.i]))
    if(used.length)count++
    for(const a of used)direct.add(a.i)
   }
   $('multiHint').textContent=count?'측면·대각선 '+direct.size+'방향 · 보정 가능 부품 '+count+'개':'측면이나 대각선 사진을 추가하면 장갑 두께를 보정할 수 있어.'
  }
  $('limbLockRow').hidden=!config.photoOnly
  $('limbLock').checked=!!config.fit?.rigid
  if(config.fit)for(const [key] of fields){
   const n=Math.round(['knee','elbow'].includes(key)?100*(config.fit[key]??.5):config.fit[key]??(key==='pelvis'?72:['projection','headSize','clearance','seams'].includes(key)?100:0))
   if(key==='join'&&$('fit-join').parentElement)$('fit-join').parentElement.hidden=!config.photoOnly||!config.chest?.shape
   if(key==='fidelity'&&$('fit-fidelity').parentElement)$('fit-fidelity').parentElement.hidden=!config.photoOnly||!Object.keys(config).some(id=>measuredWidth(id.replace(/-?1$/, ''),config[id]?.shape))
   if(key==='seams'&&$('fit-seams').parentElement)$('fit-seams').parentElement.hidden=!config.photoOnly
   $('fit-'+key).value=n;$('fval-'+key).textContent=n
  }
  review();refreshGear();refreshChains()
  const copy=pair.includes(value())&&$('mountSide').value&&config[sibling()]?.shape
  const check=config.review?.some(o=>o.name===value()&&o.i===index&&(!o.k||!$('mountSide').value||o.k===+$('mountSide').value))
  $('fixPlate').hidden=!copy&&!check
  $('copyPlate').hidden=!copy
  $('resolved').hidden=!check
  const opt=get(),name=value()
  $('mountSide').disabled=!pair.includes(name)
  const original=config.photoOnly?captured(opt.shape):photographed(name,opt)
  $('sourceStatus').hidden=!original
  if(original)$('sourceStatus').textContent=slots[name][0]+' · 사진 윤곽과 무늬 사용 중'+(opt.color?' · 도색 적용':'')
  if(config.photoOnly){
   const rows=keys().map(key=>{
    const item=config[key]
    const label=(key===name?'':key.endsWith('-1')?'오른쪽 ':'왼쪽 ')+slots[name][0]
    if(!captured(item?.shape)||item.series==='off')return label+' · 미검출'
    const used=registerViews(name,item).filter(o=>captured(item.views[o.i])).map(o=>directions[o.i])
    const excluded=Object.entries(item.views||{}).filter(([i,v])=>v&&!v.borrowed&&directions[i]&&!used.includes(directions[i])).map(([i])=>directions[i])
    return label+(item.color?' · 도색 적용':'')+(used.length?' · 입체 보정 '+used.join(' / '):' · 추가 방향 측정값 없음')+(excluded.length?' · 재확인 '+excluded.join(' / '):'')
   })
   $('sourceStatus').hidden=false
   $('sourceStatus').textContent=rows.join('\n')
  }
  $('series').hidden=config.photoOnly||!!original
  form.hidden=config.photoOnly||!!original||!config.fit||!styles[name]||!opt.shape?.skin||!!opt.shape.skin.template
  if(!form.hidden){
   form.replaceChildren(new Option('자동 · '+(opt.shape.curved?styles[name]:'일반형'),''),new Option('일반형','basic'),new Option(styles[name],'curved'))
   const more={free:'사진 윤곽형'}
   for(const [key,label] of Object.entries(more))form.add(new Option(label,key))
   const auto=opt.shape.style
   if(more[auto])form.options[0].text='자동 · '+more[auto]
   form.value=opt.form||''
  }
  $('series').querySelector('[value=red]').disabled=extras.includes(name)
  $('series').querySelector('[value=off]').disabled=!extras.includes(name)
  $('series').value=opt.series
  $('dye').value=opt.color||'#05b778'
  displayViews()
  $('removeTex').disabled=!keys().some(k=>config[k]?.texture)
  $('undoArmor').disabled=!history.length
  for(const [field] of settings){
   const n=opt[field]??(field==='depth'?100:0)
   $('adj'+field).value=n;$('val'+field).textContent=n+(['w','h','depth'].includes(field)?'%':'')
  }
  for(const b of $('paints').querySelectorAll('[data-color]'))b.setAttribute('aria-pressed',b.dataset.color===opt.color)
 }
 for(const [key,[label]] of Object.entries(slots))$('piece').add(new Option(label,key))
 $('shapes').onclick=e=>{
  const w=Number(e.target.dataset.width);if(!w)return
  snapshot()
  for(const name of ['cap','chest','core','upper','lower','thigh','shin','belt']){
   for(const key of pair.includes(name)?[name+'1',name+'-1']:[name]){
    config[key]={...(config[key]||defaults),w}
   }
  }
  show();notify('몸통과 팔다리의 장갑 폭을 '+w+'%로 조절했어.')
 }
 $('meshSwitch').onclick=()=>{
  snapshot();config.solid=!config.solid;show();activate(index)
  notify(config.solid?'입체 장갑을 켰어. 이전 저장 기체는 사진으로 다시 조립하면 원본 무늬도 반영돼.':'방향별 사진 장갑으로 전환했어.')
 }
 $('piece').onchange=()=>{last='';$('mountSide').value='';show()}
 $('mountSide').onchange=()=>{last='';show()}
 $('series').onchange=e=>change(e.target.value==='off'?{series:'off'}:{series:e.target.value,shape:null,views:null})
 $('dye').oninput=e=>change({color:e.target.value},'dye')
 $('dye').onchange=()=>{last=''}
 $('plain').onclick=()=>change({color:null})
 $('resetArmor').onclick=()=>change(defaults)
 $('clearOutline').onclick=()=>{
  snapshot();for(const id of keys())config[id]=setShape(config[id]||defaults,index,null)
  show();notify(directions[index]+' 윤곽만 해제했어.')
 }
 $('removeTex').onclick=()=>change({texture:null})
 $('undoArmor').onclick=()=>{if(history.length){config=history.pop();last='';dirty=true;activate(index);show();notify('한 단계 되돌렸어.')}}
 function swatch(color,fn){
  const b=document.createElement('button');b.style.background=color;b.dataset.color=color
  b.setAttribute('aria-label','도색 '+color);b.onclick=fn;return b
 }
 for(const color of ['#e4ecf7','#344559','#e62339','#00894d','#1479ed','#ffb32c'])
 $('paints').insertBefore(swatch(color,()=>change({color})),$('plain'))
 for(const [field,title,min,max] of settings){
  const div=document.createElement('div')
  div.innerHTML='<span>'+title+'</span><input type="range" aria-label="'+title+'" id="adj'+field+'" min="'+min+'" max="'+max+'"><output id="val'+field+'"></output>'
  $('adjust').append(div)
  $('adj'+field).oninput=e=>change({[field]:+e.target.value},field)
  $('adj'+field).onchange=()=>{last=''}
 }
 const slot=()=>$('garageSlot').value||'1'
 const storeKey=()=>slot()==='1'?'armor-v1':'armor-v1-'+slot()
 $('storeArmor').onclick=async()=>{
  const current=config,id=slot()
  try{await storage({config:current,direction:index},storeKey());if(current===config){dirty=false;last='';notify('이 브라우저에 '+id+'호기를 저장했어.')}}catch{notify('저장 공간과 권한을 확인해 줘.')}
 }
 $('readArmor').onclick=async()=>{
  try{const saved=await storage(null,storeKey());if(!saved?.config)return notify('아직 저장한 조립기가 없어.')
   if(dirty&&!confirm('저장한 조립기를 불러올까? 현재 변경은 실행 취소로 복구할 수 있어.'))return
   snapshot();history=history.slice(-1);config=saved.config;dirty=false;activate(saved.direction??0);show();notify('저장한 조립기를 불러왔어.')
  }catch{notify('조립기 저장소를 읽지 못했어.')}
 }
 textureEditor(value,patch=>{
  if(patch.batch){
   snapshot()
   for(const [slot,shape] of patch.batch){
    for(const id of pair.includes(slot)?[slot+'1',slot+'-1']:[slot]){
     const old=config[id]||defaults
     config[id]=setShape(index?old:{...old,texture:null,color:null},index,shape)
    }
   }
   show();activate(index);notify(directions[index]+' · '+patch.batch.length+'종 장착 완료 · 실행 취소로 한꺼번에 되돌릴 수 있어.');return
  }
  if(patch.shape){
   snapshot()
   for(const id of keys()){
    const old=config[id]||defaults
    config[id]=setShape(index?old:{...old,texture:null,color:null},index,patch.shape)
   }
   config.review=(config.review||[]).filter(o=>o.i!==index||o.name!==value()||o.k&&$('mountSide').value&&o.k!==+$('mountSide').value)
   show();notify(directions[index]+' '+slots[value()][0]+' 윤곽을 장착했어.')
  }else change({...patch,series:get().series==='off'?'iris':get().series})
  activate(index)
 },()=>index,registered)
 show()
 const absent={...defaults,series:'off'}
 const read=(name,k)=>{
  const opt=config[pair.includes(name)?name+(-k):name]||defaults
  return config.photoOnly&&!captured(opt.shape)?absent:opt
 }
 const model=builder(irisRig,redRig,read)
 const frame=frameArtwork(read)
 let cachedConfig,cachedFrame
 model.frame=()=>{
  if(cachedConfig!==config){cachedFrame=frame();cachedConfig=config}
  return cachedFrame
 }
 model.solid=()=>config.solid&&config.fit?config:null
 model.fit=()=>config.fit
 model.reference=()=>config.reference
 if($('upperOpen'))bindTemplate(parts=>{
  snapshot()
  config.fit??={leg:530,torso:360,arm:145,span:150,shoulder:28,knee:.5,elbow:.5,pelvis:72,stance:.55}
  config.measured??=config.fit
  config.solid=true
  config.review=config.review?.filter(issue=>!parts.some(p=>p.name===issue.name))
  for(const {name,shape} of parts)config[name]={...defaults,shape}
  $('piece').value=parts[0].name;$('mountSide').value=''
  activate(0);show();notify('상반신 장갑을 적용했어. 실행 취소로 되돌릴 수 있어.')
 })
 model.reconstruct=(views,fit,options)=>{
  if(options&&!options.full){
   const {side,index,missing}=options
   const next=patchParts(config,views,defaults,side)
   next.review=(config.review||[]).filter(o=>!views[o.i]?.some(a=>a.name===o.name&&(!o.k||!(a.k||side)||o.k===(a.k||side))))
   snapshot();config=next
   $('piece').value=views[index][0].name
   $('mountSide').value=side?String(side):''
   activate(index);show()
   notify(Object.values(views).flat().length+'개 적용 · '+(missing.length?'미검출 '+missing.join(', ')+' · ':'')+'나머지는 유지했어. 조립 저장으로 보관해 줘.')
   return
  }
  const next={photoOnly:true,fit,gear:options?.gear||{},solid:true,measured:fit,reference:options?.reference,pack:{...defaults,series:'off'},'blade1':{...defaults,series:'off'},'blade-1':{...defaults,series:'off'}}
  const names=new Set()
  function add(id,i,shape){
   next[id]=setShape(next[id]||defaults,i,shape)
  }
  for(const [direction,list] of Object.entries(views)){
   const i=Number(direction)
   for(const {name,k,shape} of list){
    names.add(name)
    const keys=pair.includes(name)?(k?[name+k]:[name+'1',name+'-1']):[name]
    for(const id of keys){
     add(id,i,shape)
     if(i===2||i===6){
      if(!views[8-i])add(id,8-i,{...reflect(shape),borrowed:true})
      if(name==='pack'||name==='blade'){
       if(!next[id].shape)add(id,0,shape)
      }
     }
    }
   }
  }
  const issues=[...new Map((options?.issues||[]).map(o=>[o.name+':'+o.k+':'+o.i,o])).values()]
  next.review=issues
  snapshot();history=history.slice(-1);config=next
  $('piece').value='head';$('mountSide').value=''
  activate(0);show()
  notify('정면 장갑 '+(18-coverage(config).missing.length)+'/18 · '+Object.keys(views).length+'방향 사용. '+(issues.length?issues.length+'개 보완 · 조립 저장 전에 확인해 줘.':'조립 저장으로 보관해 줘.'))
 }
 model.direction=()=>index
 model.selectView=i=>{index=i;last='';displayViews()}
 return model
}
// Suggested regions are normalized to a front-facing figure with arms down.
const regions={head:[.31,0,.38,.23],chest:[.24,.22,.52,.17],core:[.36,.36,.28,.09],belt:[.27,.42,.46,.11],
 cap:[.09,.21,.23,.12],upper:[.12,.3,.16,.1],lower:[.06,.37,.18,.14],fist:[.04,.49,.17,.09],
 thigh:[.25,.51,.22,.16],shin:[.21,.65,.22,.24],foot:[.16,.89,.25,.11],blade:[.15,.42,.1,.34],pack:[.14,0,.72,.37]}
function textureEditor(value,apply,direction,registered){
 let view=0
 const sources=new Map()
 const dlg=$('texture'),canvas=$('crop'),ctx=canvas.getContext('2d')
 let source,rect,start,texture,palette=[],seq=0
 let mask,shape,raw,fill=0,prev,undo=[]
 const detailBuffer=document.createElement('canvas'),detail=$('detail'),dg=detail.getContext('2d')
 function derive(mask,raw,flip){
  const shape=outline(mask,raw.width,raw.height)
  if(shape){
   shape.panels=panels(mask,raw,shape,flip,outline)
   surface(mask,raw,shape,flip)
   if(flip)shape.paths=shape.paths.map(loop=>loop.map(([x,y])=>[1000-x,y]))
  }
  return shape
 }
 function calculate(){
  shape=derive(mask,raw,!view&&pair.includes(value())&&$('mountSide').value!=='1')
  $('mountShape').disabled=$('useTrim').disabled=!shape
 }
 function edge(g,x,y,w,h){
  const path=outline(mask,texture.width,texture.height)
  if(!path)return
  const [l,t,b,c]=path.box,sx=w/texture.width,sy=h/texture.height
  trace(g,path,x+l*sx,y+t*sy,b*sx,c*sy)
  g.strokeStyle='#bcff63';g.lineWidth=Math.max(1.5,g.canvas.width/300);g.stroke()
 }
 function paintDetail(){
  const w=texture.width,h=texture.height
  const pixels=new Uint8ClampedArray(raw.data)
  for(let i=0;i<mask.length;i++)if(!mask[i])pixels[4*i+3]=Math.min(65,pixels[4*i+3])
  const tmp=detailBuffer;if(tmp.width!==w||tmp.height!==h){tmp.width=w;tmp.height=h}
  tmp.getContext('2d').putImageData(new ImageData(pixels,w,h),0,0)
  dg.clearRect(0,0,detail.width,detail.height)
  dg.drawImage(tmp,0,0,detail.width,detail.height)
  if(!prev)edge(dg,0,0,detail.width,detail.height)
  $('undoTrim').disabled=!undo.length
 }
 $('cleanPart').onchange=extract
 let byColor=false
 function brushMode(smart){
  byColor=smart
  $('byColor').setAttribute('aria-pressed',smart);$('byBrush').setAttribute('aria-pressed',!smart)
  $('brushSize').hidden=smart;$('colorRange').hidden=!smart
  $('paintHint').textContent=smart?'지우기 또는 복원을 고르고 같은 색으로 이어진 부분을 한 번 눌러 줘.':'밝은 부분이 장갑이 돼. 빠진 곳은 복원하고 주변 부품은 지워 줘.'
 }
 $('byBrush').onclick=()=>brushMode(false)
 $('byColor').onclick=()=>brushMode(true)
 function mode(n){
  fill=n;$('trim').setAttribute('aria-pressed',!n);$('include').setAttribute('aria-pressed',!!n)
 }
 function editing(on){
  $('retouch').hidden=!on
  $('useLinked').hidden=on||!registered(view)
  for(const elem of [canvas,$('shapeTools'),$('suggestions'),$('texInfo'),$('tone').parentElement,$('testPic').parentElement,dlg.querySelector('p')])elem.hidden=on
  if(on){
   const s=620/Math.max(texture.width,texture.height)
   detail.width=Math.max(1,Math.round(texture.width*s));detail.height=Math.max(1,Math.round(texture.height*s))
   prev=null;mode(0);brushMode(false);paintDetail()
  }
 }
 function dab(e){
  const r=detail.getBoundingClientRect(),w=texture.width,h=texture.height
  const p=[(e.clientX-r.left)*w/r.width,(e.clientY-r.top)*h/r.height]
  if(byColor){
   const n=pickRegion(mask,raw,...p,+$('similarity').value,fill)
   if(!n)undo.pop()
   $('paintHint').textContent=n?'경계를 확인해 줘. 너무 넓게 바뀌면 되돌리고 색 허용치를 낮춰 줘.':'변경할 부분을 눌러 줘. 지울 때는 밝은 곳, 복원할 때는 어두운 곳이야.'
   calculate();paintDetail();return
  }
  brush(mask,w,h,prev||p,p,Math.max(1,+$('penSize').value*Math.max(w,h)/100),fill)
  prev=p;paintDetail()
 }
 detail.onpointerdown=e=>{
  if(prev||!e.isPrimary)return
  undo.push(mask.slice());if(undo.length>12)undo.shift()
  detail.setPointerCapture(e.pointerId);dab(e)
 }
 detail.onpointermove=e=>{if(prev&&detail.hasPointerCapture(e.pointerId))dab(e)}
 detail.onlostpointercapture=()=>{prev=null;calculate();paintDetail()}
 $('trim').onclick=()=>mode(0);$('include').onclick=()=>mode(1)
 $('undoTrim').onclick=()=>{if(undo.length){mask=undo.pop();calculate();paintDetail()}}
 $('editShape').onclick=()=>editing(true)
 $('reselect').onclick=()=>{editing(false);extract()}
 $('useTrim').onclick=$('mountShape').onclick=()=>{if(shape)finish({shape,color:null,texture:null})}
 $('cutLevel').oninput=e=>{$('levelText').textContent=e.target.value}
 $('cutLevel').onchange=e=>{source.t=+e.target.value;source.cut(source.t);source.refresh();profileGuide(source);source.legs=legRegions(source);prepare(source,view,source.linked);extract()}
 function redraw(){
  ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.globalAlpha=.22;ctx.drawImage(source.original,0,0);ctx.globalAlpha=1;ctx.drawImage(source.c,0,0)
  ctx.fillStyle='#04111599';ctx.beginPath();ctx.rect(0,0,canvas.width,canvas.height);ctx.rect(...rect);ctx.fill('evenodd')
  ctx.strokeStyle='#bafb59';ctx.lineWidth=Math.max(2,canvas.width/230);ctx.strokeRect(...rect)
 }
 function extract(){
  const [x,y,w,h]=rect,c=document.createElement('canvas'),s=Math.min(1,240/Math.max(w,h))
  c.width=Math.max(1,Math.round(w*s));c.height=Math.max(1,Math.round(h*s))
  const g=c.getContext('2d');g.drawImage(source.c,x,y,w,h,0,0,c.width,c.height)
  texture=g.getImageData(0,0,c.width,c.height)
  g.clearRect(0,0,c.width,c.height);g.drawImage(source.original,x,y,w,h,0,0,c.width,c.height)
  raw=g.getImageData(0,0,c.width,c.height)
  const alpha=new Uint8Array(c.width*c.height)
  for(let i=0;i<alpha.length;i++)alpha[i]=+(texture.data[i*4+3]>115)
  mask=$('cleanPart').checked?separate(source,rect,value(),alpha,c.width,c.height):alpha;undo=[];calculate();redraw();edge(ctx,x,y,w,h)
  if($('cleanPart').checked)for(let i=0;i<mask.length;i++)if(!mask[i])texture.data[i*4+3]=0
  palette=tones(texture.data)
  $('suggestions').replaceChildren()
  for(const color of palette){
   const b=document.createElement('button');b.style.background=color;b.setAttribute('aria-label','사진 색상 '+color)
   b.onclick=()=>finish({color});$('suggestions').append(b)
  }
  $('tone').disabled=$('stamp').disabled=!palette.length
  $('stamp').hidden=!!view
  $('texInfo').textContent=shape&&view?'형태 적용은 이 방향에만 반영돼. 도색은 모든 방향에 적용돼.':!shape?'윤곽이 작거나 비어 있어. 영역이나 배경 제거 강도를 조절해 줘.':palette.length?'색을 누르면 모든 방향에 적용돼. 무늬는 정면과 앞 대각선에서 보여.':'기체가 있는 부분을 다시 선택해 줘.'
 }
 function boundsFor(name,flip){
  if(name==='cap'&&source.cutGuide&&!source.linked)return source.cutGuide.cap
  const linked=suggestRegion(source,view,name,flip)
  if(linked)return linked
  if(view>=3&&view<=5&&pair.includes(name)&&!source.legs[name])flip=!flip
  let [x,y,w,h]=source.bounds
  const fixture={head:[.402,0,.196,.147],chest:[.35,.165,.3,.165],cap:[.278,.143,.136,.151],upper:[.184,.183,.092,.077],lower:[.07,.166,.12,.105],fist:[.002,.176,.068,.087],core:[.405,.33,.19,.095],belt:[.385,.416,.23,.105],thigh:[.312,.504,.144,.18],shin:[.354,.727,.128,.18],foot:[.334,.906,.162,.094]}
  const [a,b,r,t]=source.legs[name]||(source.key==='example'&&fixture[name])||regions[name]
  return [x+(flip?1-a-r:a)*w,y+b*h,r*w,t*h]
 }
 function suggest(){
  rect=boundsFor(value(),pair.includes(value())&&$('mountSide').value==='1');extract()
 }
 const batch=$('batchParts')
 $('multiShape').onclick=()=>{
  const options=new Map()
  const update=()=>{
   const count=[...options].filter(([button])=>button.getAttribute('aria-pressed')==='true').length
   $('useBatch').textContent=count+'종 장착';$('useBatch').disabled=!count
  }
  $('candidates').replaceChildren()
  for(const name of ['head','chest','cap','lower','belt','thigh','shin','foot']){
   const region=boundsFor(name,false),[x,y,w,h]=region
   const c=document.createElement('canvas'),s=Math.min(1,210/Math.max(w,h))
   c.width=Math.max(1,Math.round(w*s));c.height=Math.max(1,Math.round(h*s))
   const g=c.getContext('2d');g.drawImage(source.c,x,y,w,h,0,0,c.width,c.height)
   const pic=g.getImageData(0,0,c.width,c.height),alpha=new Uint8Array(c.width*c.height)
   for(let i=0;i<alpha.length;i++)alpha[i]=+(pic.data[i*4+3]>115)
   const candidate=derive($('cleanPart').checked?separate(source,region,name,alpha,c.width,c.height):alpha,pic,!view&&pair.includes(name))
   if(!candidate)continue
   const b=document.createElement('button'),thumb=document.createElement('canvas')
   thumb.width=154;thumb.height=136
   const pen=thumb.getContext('2d'),slot=slots[name],ratio=Math.min(137/slot[3],119/slot[4])
   pen.translate(77,68);pen.scale(ratio,ratio);pen.translate(-slot[1]-slot[3]/2,-slot[2]-slot[4]/2)
   const reversed=view>0&&view<4
   if(reversed)pen.scale(-1,1)
   plate(slot,candidate,Math.min(view,8-view),null,reversed?-1:1,!!view)(pen)
   b.setAttribute('aria-pressed','true');b.append(thumb,slot[0])
   b.onclick=()=>{b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');update()}
   options.set(b,[name,candidate]);$('candidates').append(b)
  }
  update()
  $('useBatch').onclick=()=>{
   const list=[...options].filter(([b])=>b.getAttribute('aria-pressed')==='true').map(([,v])=>v)
   batch.close();finish({batch:list})
  }
  batch.querySelector('h3').textContent=directions[view]+' 사진에서 찾은 장갑'
  batch.showModal()
 }
 $('cancelBatch').onclick=()=>batch.close()
 batch.onclose=()=>{$('candidates').replaceChildren();$('useBatch').onclick=null}
 function profileGuide(p){
  p.cutGuide=null
  if(view===2||view===6){
   try{p.cutGuide=locate(p,view).cut}catch{/* Allow close-up photos without legs. */}
  }
 }
 function load(image,key='armor',linked=null){
  const p=photo(image,key)
  if(p.bounds[2]<4||p.bounds[3]<4){p.mask.fill(1);p.bounds=p.refresh()}
  p.original=document.createElement('canvas');p.original.width=p.w;p.original.height=p.h
  p.original.getContext('2d').putImageData(p.raw,0,0)
  profileGuide(p);p.legs=legRegions(p);prepare(p,view,linked)
  sources.delete(view);sources.set(view,p)
  if(sources.size>2)sources.delete(sources.keys().next().value)
  displaySource(p)
 }
 function displaySource(p){
  source=p;editing(false);$('cutLevel').value=$('levelText').textContent=p.t;canvas.width=p.w;canvas.height=p.h;suggest()
 }
 $('decal').onclick=()=>{
  view=direction();source=sources.get(view)
  $('texName').textContent=directions[view]+' · '+slots[value()][0]
  $('useLinked').hidden=!registered(view)
  $('testPic').hidden=view!==0
  dlg.showModal();editing(false)
  if(source)displaySource(source)
  else{
   for(const elem of [canvas,$('shapeTools'),$('suggestions'),$('texInfo'),$('tone').parentElement])elem.hidden=true
  }
 }
 $('useLinked').onclick=()=>{
  const pic=registered(view);if(pic){seq++;load(pic.c,'linked',pic.rig)}
 }
 $('testPic').onclick=()=>{seq++;load(sample(),'example')}
 $('sourcePic').onchange=async e=>{
  const file=e.target.files[0];if(!file)return
  const n=++seq,url=URL.createObjectURL(file);e.target.value=''
  try{const im=new Image();im.src=url;await im.decode();if(n===seq)load(im)}
  catch{$('texInfo').textContent='사진을 읽을 수 없어. 다른 사진을 선택해 줘.'}finally{URL.revokeObjectURL(url)}
 }
 function position(e){
  const r=canvas.getBoundingClientRect()
  return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*canvas.width,Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))*canvas.height]
 }
 canvas.onpointerdown=e=>{start=position(e);canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{
  if(!start)return
  const [a,b]=start,[x,y]=position(e)
  if(Math.abs(a-x)<4||Math.abs(b-y)<4)return
  rect=[Math.min(a,x),Math.min(b,y),Math.abs(a-x),Math.abs(b-y)];redraw()
 }
 canvas.onlostpointercapture=()=>{if(start){start=null;extract()}}
 function finish(patch){apply(patch);dlg.close()}
 $('stamp').onclick=()=>finish({texture,shape:null})
 $('tone').onclick=()=>finish({color:palette[0]})
 $('dismiss').onclick=()=>dlg.close()
 dlg.onclose=()=>{seq++;start=null}
}
