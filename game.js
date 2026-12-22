import {solidView} from './solid-view.js'
import {comparison} from './compare.js'
import {zoom} from './zoom.js'
import {autoBuild} from './autobuild.js'
import {Quality,thumbnail} from './performance.js'
import {measure,loadout,launchOffset} from './fit.js'
import {linkView} from './kit.js'
import {workshop} from './workshop.js'
import {irisParts} from './iris.js'
import {compile,drawKit} from './kit.js'
import {setup} from './setup.js'
import {sample} from './sample.js'
let sheet=null,kit=null,connecting=false
import {Motion,stridePitch} from './motion.js'
import {assemble,animate} from './rig.js'

import {photo} from './scan.js'
import * as T from './t.js'
const $=id=>document.getElementById(id), stage=$('stage'),v=$('view'), scene=new T.Scene(),cam=new T.PerspectiveCamera(38,1,.1,160)
let r,software=false
try{r=new T.WebGLRenderer({canvas:v,antialias:true,alpha:true})}catch(e){software=true;r=fallback()}
const paintSolid=solidView(r,software)
const quality=new Quality(),fps=$('fps')
try{quality.set(localStorage.getItem('ironframe.quality'));fps.hidden=localStorage.getItem('ironframe.fps')!=='on'}catch{}
let actorScale=1
function applyQuality(){
 const scale=quality.scale(devicePixelRatio)
 actorScale=scale.actor
 r.setPixelRatio(scale.world)
}
function showStats(){
 $('stats').setAttribute('aria-pressed',String(!fps.hidden))
 fps.textContent='… FPS'
}
$('quality').value=quality.mode
$('quality').onchange=e=>{
 quality.set(e.target.value);applyQuality();showStats()
 try{localStorage.setItem('ironframe.quality',quality.mode)}catch{}
}
$('stats').onclick=()=>{
 fps.hidden=!fps.hidden;showStats()
 try{localStorage.setItem('ironframe.fps',fps.hidden?'off':'on')}catch{}
}
applyQuality();showStats()
new ResizeObserver(()=>{let w=stage.clientWidth,h=stage.clientHeight;r.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}).observe(stage)
scene.background=new T.Color(0x182733);scene.fog=new T.FogExp2(0x374f60,.033)
scene.add(new T.HemisphereLight(0xdff6ff,0x83889a,1.65))
for(let [x,y,z,c,n] of [[4,7,3,0xffebda,2.2],[-3,4,-3,0x9fe5ff,3]]){let l=new T.DirectionalLight(c,n);l.position.set(x,y,z);scene.add(l)}
const group=(p,x=0,y=0,z=0)=>{let a=new T.Group();a.position.set(x,y,z);p.add(a);return a}
const geo=new T.BoxGeometry(),mats=new Map(),dark=0x222e3b,steel=0x465566,ice=0x80faff,amber=0xff6025
function part(p,x,y,z,w,h,d,c,shape=geo){if(!mats.has(c))mats.set(c,c===ice||c===0xff4230||c===0xd9f8ff?new T.MeshBasicMaterial({color:c}):new T.MeshStandardMaterial({color:c,metalness:.31,roughness:.57}))
let o=new T.Mesh(shape,mats.get(c));o.position.set(x,y,z);o.scale.set(w,h,d);p.add(o);return o}
const cyl=new T.CylinderGeometry(1,1,1,32),ball=new T.IcosahedronGeometry(1,1)
function armor(){let s=new T.Shape();s.moveTo(-.5,-.32);for(let [x,y] of [[-.32,-.5],[.32,-.5],[.5,-.32],[.5,.32],[.32,.5],[-.32,.5],[-.5,.32]])s.lineTo(x,y);s.closePath();return new T.ExtrudeGeometry(s,{depth:.88,bevelThickness:.06,bevelSize:.045,bevelSegments:1}).center()}
const plate=armor()
let bay=group(scene),arena=group(scene);arena.visible=false
const actor=$('actor'),pen=actor.getContext('2d'),names=['정면','우측 앞','우측','우측 뒤','후면','좌측 뒤','좌측','좌측 앞'],order=[0,2,4,6,1,3,5,7]
const magnify=zoom(actor,true)
for(const id of ['crop','detail','guide','mask','skeleton'])zoom($(id))
let base=group(scene),custom=group(scene),me=base,playing=false,done=false,angle=0,drag=null,pics=Array(8).fill(null),index=0,busy=false,face=0
const poses=names
const redRig=assemble(),irisRig=assemble(null,irisParts)
let rigs=irisRig,pose=7,phase=0,pace=0,hover=0,aim=0,viewIndex=7
const motion=$('motion')
const overlay=comparison($('overlay'),$('opacity'),$('opacityVal'),()=>{
 pose=viewIndex=0;mode='idle';resetMotion(0);preset(mod)
 for(const b of motion.children)b.setAttribute('aria-pressed',b.dataset.move==='idle')
})
let mode='idle',motor=new Motion(-Math.PI/4),previewTime=0,track={preview:true,x:0,z:0},endTime=0
function resetMotion(yaw=pose*Math.PI/4){
 motor=new Motion(yaw);fitStance();previewTime=0;track={preview:true,x:0,z:0};endTime=0;aim=0
}
function preview(dt){
 const cycle=mode==='break'?3:mode==='fall'?2.4:mode==='turn'||mode==='stop'?2.6:1.65
 const before=previewTime
 previewTime=(before+dt)%cycle
 if(!before||previewTime<before){
 if(['hit','kick','fall','break','punch','slash'].includes(mode)){
 if(mode==='break')resetMotion()
 motor.act(mode);previewTime=dt
 }
 if(['jump','air'].includes(mode))motor.jump()
 }
 let speed=mode==='run'||mode==='stop'&&previewTime<1.2?7:['walk','turn','back'].includes(mode)?3.8:0
 const heading=pose*Math.PI/4+(mode==='turn'&&previewTime>1.3?Math.PI:0)
 motor.update(track,dt,{heading,speed,back:mode==='back',block:mode==='guard',dash:mode==='boost'&&previewTime<1.1||mode==='air'&&previewTime>.39&&previewTime<.67})
}

motion.onclick=e=>{
 if(!e.target.dataset.move)return
 overlay.stop()
 if(!['walk','run','idle','back'].includes(mode)||!['walk','run','idle','back'].includes(e.target.dataset.move))resetMotion()
 mode=e.target.dataset.move
 for(let b of motion.children)b.setAttribute('aria-pressed',b===e.target)
}
function fitStance(){
 const body=me===base&&rigs?.fit?.()
 const fit=kit&&me===custom?measure(kit.main):body?{stride:body.leg/530,stance:[body.stance??.57,body.stance??.57]}:null
 motor.stance=fit?.stance
 motor.stride=fit?.stride??1
}
function select(a){me=a;if(a===custom){$('bench').hidden=true;for(const id of ['work','red','iris'])$(id).setAttribute('aria-pressed',false)}fitStance();$('unit').textContent=a===base?(rigs===irisRig?'IRIS–02':rigs===redRig?'RED–01':'MOD–01'):'CUSTOM';$('kind').textContent=a===base?(rigs===irisRig?'ARMOR UNIT':rigs===redRig?'STANDARD UNIT':'MY BUILD'):'MY UNIT'}
function pick(i){if(kit){motion.hidden=false;select(custom);$('dir').textContent=names[pose];return}motion.hidden=!!pics[i];face=i;select(pics[i]?custom:base);$('dir').textContent=me===base?poses[pose]:names[i]}
function preset(r){
 rigs=r;select(base);motion.hidden=false
 $('bench').hidden=r!==mod
 if(r!==mod||pose!==0)overlay.stop()
 if(r===mod){mod.selectView(pose);overlay.update(mod.reference())}
 $('work').setAttribute('aria-pressed',r===mod)
 $('iris').setAttribute('aria-pressed',r===irisRig)
 $('red').setAttribute('aria-pressed',r===redRig)
 $('demo').textContent=$('unit').textContent+'로 훈련하기'
 $('prev').disabled=$('next').disabled=false
 $('dir').textContent=poses[pose]
}
const mod=workshop({irisRig,redRig,storage,registered:i=>pics[i],activate:i=>{
 if(Number.isInteger(i)){pose=viewIndex=i;resetMotion()}
 preset(mod)
}})
autoBuild(i=>pics[i],(views,fit,options)=>{
 mod.reconstruct(views,fit,options)
 motion.querySelector('[data-move=idle]').click()
 stage.scrollIntoView({block:'start'})
})
$('work').onclick=()=>{pose=viewIndex=mod.direction();resetMotion();preset(mod)}
$('iris').onclick=()=>preset(irisRig)
$('red').onclick=()=>preset(redRig)
function step(n){if(me===base){pose=(pose+n+8)%8;preset(rigs);return}if(kit||!pics.some(Boolean)){pose=(pose+n+8)%8;pick(face);return}let i=face;do{i=(i+n+8)%8}while(!pics[i]);pick(i)}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
actor.onpointerdown=e=>{drag=e.clientX;actor.setPointerCapture(e.pointerId)}
actor.onpointermove=e=>{if(drag===null)return;let d=e.clientX-drag;if(playing)angle+=d*.012;else if(Math.abs(d)<36)return;else step(Math.sign(d));drag=e.clientX}
actor.onlostpointercapture=()=>drag=null
let msg=t=>$('msg').textContent=t
function status(){
 let n=pics.filter(Boolean).length
 $('baseTools').hidden=!sheet
 $('spread').disabled=$('sample').disabled=busy
 $('rigLabel').textContent=sheet?'사진 교체':'＋ 펼친 사진 선택'
 if(sheet){
 $('thumb').src=thumbnail(sheet)
 $('kitState').textContent=kit?'관절 19개 · 연결 완료':'관절 설정 필요'
 }
 $('count').textContent=n+' / 8';$('build').disabled=$('save').disabled=busy||n<5||pics.some(p=>p&&p.bounds.slice(2).some(v=>v<5))
 $('save').disabled=busy||(!sheet&&!n)
 if(sheet)$('build').disabled=busy||!kit
 $('batch').disabled=busy
 $('slots').replaceChildren()
 for(let i of order){
 let p=pics[i],l=document.createElement(p?'button':'label')
 if(p){let img=new Image();img.src=thumbnail(p);l.append(img);l.onclick=()=>edit(i);l.disabled=busy}
 else{l.innerHTML='<b>+</b><input type=file accept="image/*" aria-label="'+names[i]+'">';l.lastChild.disabled=busy;l.lastChild.onchange=e=>add(e.target,[i])}
 const linked=p?.rig&&(!p.rig.profile||p.rig.profile===i);if(linked)l.className='linked';l.append((linked?'✓ ':'')+names[i]);$('slots').append(l)}
 if(!pics[face])face=Math.max(0,pics.findIndex(Boolean));pick(face)
 $('prev').disabled=$('next').disabled=!kit&&n===1
}
names.forEach((n,i)=>$('direction').add(new Option(n,i)))
async function decode(src){let im=new Image();im.src=src;await im.decode();return im}
async function add(input,slots){
 let files=[...input.files];input.value='';if(!files.length)return
 busy=true;status();let failed=0
 for(let f of files){if(!slots.length){failed++;continue}
 let url=URL.createObjectURL(f)
 try{let im=await decode(url),c=document.createElement('canvas');c.width=c.height=48;c.getContext('2d').drawImage(im,0,0,48,48);let key=c.toDataURL()
 if(pics.some(p=>p?.key===key))throw Error()
 let p=photo(im,key);face=slots.shift();pics[face]=p
 }catch{failed++}finally{URL.revokeObjectURL(url)}}
 busy=false;rebuild();status();msg(failed?failed+'장 제외 · 중복, 파일 형식, 빈칸을 확인해 줘.':$('build').disabled?'관절용 사진을 설정하거나 기존 사진 모드용 5장을 등록해 줘.':'출격 준비 완료 · 화면을 끌어 방향을 확인해 줘.')
}
$('batch').onchange=e=>add(e.target,order.filter(i=>!pics[i]))
$('build').onclick=()=>start(custom)
function storage(data,key="main"){return new Promise((resolve,reject)=>{
 let req=indexedDB.open('ironframe2',1);req.onupgradeneeded=()=>req.result.createObjectStore('units');req.onerror=reject
 req.onsuccess=()=>{let db=req.result,tx=db.transaction('units',data?'readwrite':'readonly'),s=tx.objectStore('units'),q=data?s.put(data,key):s.get(key);tx.oncomplete=()=>{db.close();resolve(q.result)};tx.onabort=reject}
})}
function pack(p){return p&&({raw:p.raw,mask:p.mask,key:p.key,t:p.t,rig:p.rig})}
function unpack(a){
 if(!a)return null
 let c=document.createElement('canvas');c.width=a.raw.width;c.height=a.raw.height
 c.getContext('2d').putImageData(a.raw,0,0)
 const p=photo(c,a.key);p.mask.set(a.mask);p.t=a.t;p.bounds=p.refresh();p.rig=a.rig;return p
}
function cached(p,index=-1){
 if(!p?.rig||p.rig.profile&&p.rig.profile!==index)return null
 if(!p.compiled)p.compiled=compile(p,p.rig)
 return p.compiled
}
function rebuild(){
 const main=sheet?.rig?cached(sheet):null
 kit=main?{main,views:pics.map(cached).map(v=>linkView(main,v))}:null
 if(kit){
  main.gear=loadout(main)
  for(const v of kit.views)if(v)v.gear=loadout(main,v)
 }
}
function openRig(p,i){
 if(!p||p.bounds[2]<20||p.bounds[3]<30){msg('배경 편집에서 기체를 먼저 복원해 줘.');return}
 setup(p,i<0?'기본 관절 설정':'방향 연결 · '+names[i],result=>{
 p.compiled=result;rebuild();pose=Math.max(0,i);resetMotion();status()
 if(kit){motion.querySelector('[data-move=walk]').click();stage.scrollIntoView({block:'start'})}
 msg('관절을 적용했어. 동작 확인 후 기체 저장을 눌러 줘.')
 },i)
}
async function install(im){
 if(sheet&&!confirm('관절용 사진과 기본 관절 설정을 교체할까? 방향별 사진은 유지돼.'))return
 sheet=photo(im,'spread');kit=null;status();openRig(sheet,-1)
}
$('spread').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return
 const url=URL.createObjectURL(f)
 try{await install(await decode(url))}catch{msg('사진을 열 수 없어. PNG 또는 JPG로 다시 시도해 줘.')}finally{URL.revokeObjectURL(url)}
}
$('sample').onclick=()=>install(sample())
$('bones').onclick=()=>openRig(sheet,-1)
$('bg').onclick=()=>edit(-1)
$('save').onclick=async()=>{try{await storage({version:2,pics:pics.map(pack),sheet:pack(sheet)});msg('방향 사진과 관절 설정을 이 브라우저에 저장했어.')}catch{msg('저장 공간과 브라우저 권한을 확인해 줘.')}}
$('load').onclick=async()=>{if(busy)return;$('legacy').open=true;try{let data=await storage();if(!data)return msg('저장된 기체가 없어.')
 if((sheet||pics.some(Boolean))&&!confirm('현재 사진과 관절을 저장된 기체로 바꿀까?'))return
 const loaded=(Array.isArray(data)?data:data.pics).map(unpack),basePhoto=unpack(data.sheet)
 pics=loaded;sheet=basePhoto;pose=0;resetMotion();rebuild();status();msg('기체를 불러왔어.')}catch{msg('저장된 기체를 읽지 못했어.')}}
status()
part(arena,0,-.22,0,85,.4,85,0x253540);arena.add(new T.GridHelper(80,40,0x729aaa,0x476475))
for(let j=0;j<48;j++){let a=group(arena);a.rotation.y=j*Math.PI/24;let h=3+Math.random()*14;part(a,0,h/2,-32,4,h,4,dark);part(a,0,1,-29.9,3.7,.08,.12,ice);part(a,0,.25,-24,3.1,.5,.3,steel)}
let foes=[],shots=[],keys={},sx=0,sy=0,life,kills,cd,dash,fire,time,hit
function spawn(){let a=group(arena),t=Math.random()*6.28;a.position.set(13*Math.cos(t),2,13*Math.sin(t));part(a,0,0,0,1.8,1.12,1.26,dark,plate);part(a,0,0,.7,1,.28,.2,0xff4230)
for(let s of [-1,1]){part(a,s*1.1,0,0,.51,1.6,1,0xb33027,plate).rotation.z=-s*.42;part(a,s*.6,-.6,.36,.23,.23,1.2,steel)}
a.userData={hp:3,t:1+Math.random()};foes.push(a)}
function start(a){overlay.stop();resetMotion(0);keys={};sx=sy=0;phase=pace=hover=aim=0;viewIndex=pose=7;slash=skill=0;select(a);for(let o of [...foes,...shots])arena.remove(o);foes=[];shots=[];done=false;playing=true;life=100;fire=kills=cd=dash=time=hit=0;angle=0
me.position.set(0,0,0);bay.visible=false;arena.visible=true;document.body.className='play';$('hud').hidden=false;$('result').hidden=true;for(let i=0;i<3;i++)spawn()}
$('demo').onclick=()=>{preset(rigs);start(base)};$('retry').onclick=()=>start(me)
$('back').onclick=$('exit').onclick=()=>{playing=done=false;if(me===base&&rigs===mod)pose=viewIndex=mod.direction();resetMotion();actor.style.filter='';stage.style.boxShadow='';me.position.set(0,0,0);me.rotation.y=0;angle=0;bay.visible=true;arena.visible=false;document.body.className='';$('hud').hidden=$('result').hidden=true;me===base?preset(rigs):pick(face)}
function pressAction(code){
 if(!playing||done)return
 if(code==='KeyE')motor.jump()
 if(dash>0||motor.y||motor.prep)return
 if(code==='KeyJ')motor.act('punch')
 if(code==='KeyK')motor.act('kick')
}
onkeydown=e=>{if(playing&&['Space','KeyF'].includes(e.code))e.preventDefault();if(!e.repeat)pressAction(e.code);keys[e.code]=true};onkeyup=e=>keys[e.code]=false;onblur=()=>{keys={};sx=sy=0}
let pad=$('pad')
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pad.onpointermove(e)}
pad.onpointermove=e=>{if(!pad.hasPointerCapture(e.pointerId))return;let b=pad.getBoundingClientRect(),x=e.clientX-b.x-52,y=e.clientY-b.y-52,n=Math.max(36,Math.hypot(x,y));sx=x/n;sy=y/n;$('nub').style.transform='translate('+sx*32+'px,'+sy*32+'px)'}
pad.onlostpointercapture=()=>{sx=sy=0;$('nub').style.transform=''}
for(const b of document.querySelectorAll('[data-key]')){
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[b.dataset.key]=true;pressAction(b.dataset.key)}
 b.onlostpointercapture=()=>keys[b.dataset.key]=false
}
function boost(){if(playing&&!done&&cd<=0&&!motor.action){cd=2;dash=.23}}
$('boost').onpointerdown=boost
function shot(from,to,bad){let a=part(arena,from.x,from.y,from.z,.16,.16,bad?.58:1,bad?0xff4230:ice);a.lookAt(to);a.userData={bad,vel:to.clone().sub(from).normalize().multiplyScalar(bad?9:43),ttl:5};shots.push(a)}
function tick(dt){
time+=dt;slash-=dt;skill-=dt;cd-=dt;dash-=dt;fire-=dt;hit-=dt
if(keys.Space)boost()
if(dash<=0&&!motor.y&&!motor.prep){
 if(keys.KeyF)strike()
 else if(keys.KeyJ)motor.act('punch')
 else if(keys.KeyK)motor.act('kick')
}
$('blade').textContent=skill>0?skill.toFixed(1):'참격'
let x=sx+(+!!keys.KeyD)-(+!!keys.KeyA),z=sy+(+!!keys.KeyS)-(+!!keys.KeyW),mag=Math.hypot(x,z),p=me.position
if(mag<=.08)x=z=mag=0
const back=!!keys.KeyQ&&dash<=0,block=!!keys.KeyL&&dash<=0
let walking=keys.ShiftLeft||keys.ShiftRight||mag<.69
let center=p.clone();center.y=2+motor.y
foes.sort((a,b)=>a.position.distanceTo(center)-b.position.distanceTo(center))
let target=foes[0]
const facing=target?Math.atan2(target.position.x-p.x,target.position.z-p.z):motor.yaw
let heading=back||block||(!mag&&dash<=0)?facing:mag?angle+Math.atan2(x,z):motor.yaw
if(motor.action||motor.prep)heading=motor.yaw
const speed=dash>0?27:back?3.8:block?0:Math.min(mag,1)*(walking?4.3:7)
const contact=motor.update(p,dt,{heading,speed,back,block,dash:dash>0})
me.rotation.y=motor.yaw
center.copy(p);center.y=2+motor.y
if(contact)impact(contact)
if(target&&foes.includes(target)&&fire<=0&&!motor.action&&dash<=0&&!block&&!motor.prep){
 const gear=me===custom&&kit&&(kit.views[viewIndex]||kit.main).gear
 const origin=center.clone()
 if(gear&&gear.gun>=0){
  const delta=launchOffset(kit.main,gear.shoot,motor.yaw)
  origin.x+=delta.x;origin.z+=delta.z
 }
 shot(origin,target.position,false);fire=.32
}
for(let f of foes){let d=f.userData,q=f.position;f.lookAt(center);if(q.distanceTo(center)>6)f.translateZ(dt*(2+kills*.13));f.translateX(dt*1.6);if((d.t-=dt)<0){shot(q,center.clone(),true);d.t=1.2}}
shots=shots.filter(o=>{let d=o.userData;o.position.addScaledVector(d.vel,dt)
if(d.bad&&o.position.distanceTo(center)<1.32){if(dash<=0&&hit<=0){const guarded=motor.guard>.55&&(-d.vel.x*Math.sin(motor.yaw)-d.vel.z*Math.cos(motor.yaw))>1
 if(!motor.locked){
 life=Math.max(0,life-(guarded?2:10));hit=guarded?.08:.28
 if(!guarded||!life){motor.act(!life?'break':Math.floor((life+10)/30)!==Math.floor(life/30)?'fall':'hit');slash=0}
 }}return arena.remove(o),false}
if(!d.bad)for(let f of foes)if(f.position.distanceTo(o.position)<1.44){arena.remove(o);f.scale.setScalar(.81);if(--f.userData.hp===0){kill(f)}return false}
return (d.ttl-=dt)>0||(arena.remove(o),false)})
$('hp').value=life;$('score').textContent='격추 '+kills+' / 10';$('boost').textContent=cd>0?cd.toFixed(1):'부스트'
stage.style.boxShadow=hit>0?'inset 0 0 45px red':'none';actor.style.filter=hit>0?'sepia(.8) saturate(3)':''
if(life<=0||kills>=10){done=true;$('out').textContent=life<=0?'기체 파손 · '+kills+'기 격추':'임무 완료 · '+time.toFixed(1)+'초';$('result').hidden=life<=0;$('hud').hidden=true;actor.style.filter=''}
return mag>.08?(walking?.55:1):0}
let last=0
const dialogs=[...document.querySelectorAll('dialog')]
document.addEventListener('visibilitychange',()=>{last=0;quality.reset();keys={};sx=sy=0;$('nub').style.transform=''})
function loop(t){
 requestAnimationFrame(loop)
 if(document.hidden||dialogs.some(d=>d.open)){last=0;return}
 const elapsed=last?t-last:16.67
 if(!last)quality.reset()
 last=t
 const before=quality.level,rate=quality.sample(elapsed)
 if(before!==quality.level)applyQuality()
 if(rate&&!fps.hidden)fps.textContent=rate+' FPS · '+['고화질','균형','절전'][quality.level]
 let dt=Math.min(.04,elapsed/1000)
 let walk=playing&&!done?tick(dt):0
if(done&&life<=0){endTime+=dt;motor.update(me.position,dt);if(endTime>1.65)$('result').hidden=false}
if(!playing)preview(dt)
if(done&&life>0){motor.update(me.position,dt);slash=0;hit=0}
let dist=playing?Math.max(19,13/cam.aspect):Math.max(9.15,5.8/cam.aspect),p=me.position
cam.position.set(p.x+Math.sin(angle)*dist,playing?19:2.48,p.z+Math.cos(angle)*dist);cam.lookAt(p.x,playing?1.35:2.42,p.z);if(playing)r.render(scene,cam);draw(t,walk,dt)}
requestAnimationFrame(loop)
function fallback(){
let c=v.getContext('2d'),w,h,proj=new T.Matrix4(),m=new T.Matrix4(),pt=new T.Vector3()
return {setPixelRatio(){},setSize(x,y){w=v.width=x;h=v.height=y},render(){
scene.updateMatrixWorld();cam.updateMatrixWorld();proj.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
if(!w||!h)return;let grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#0e1823');grad.addColorStop(.55,'#547383');grad.addColorStop(1,'#0a1018');c.fillStyle=grad;c.fillRect(0,0,w,h)
let faces=[]
function project(x,y,z){pt.set(x,y,z).applyMatrix4(m);return [(1+pt.x)*w/2,(1-pt.y)*h/2,pt.z]}
function face(ps,color,f){if(ps.some(p=>p[2]>1))return
let [a,b,d]=ps;if((b[0]-a[0])*(d[1]-a[1])>(b[1]-a[1])*(d[0]-a[0]))return
let z=ps.reduce((s,p)=>s+p[2],0)/ps.length
faces.push([z,ps,'rgb('+color.map(t=>Math.min(255,t*f|0)).join(',')+')'])}
m.copy(proj)
function line(a,b){if(a[2]>1||b[2]>1)return;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke()}
c.strokeStyle='#89c3d744'
for(let i=-30;i<=30;i+=2)for(let j=-30;j<30;j+=2){line(project(i,0,j),project(i,0,j+2));line(project(j,0,i),project(j+2,0,i))}
if(!playing){for(let rad of [3,2.8,2.63,2.59,2.1]){c.strokeStyle=rad===2.63?'#81f5ff':'#70848d';for(let j=0;j<96;j++){let p=k=>project(rad*Math.cos(k*Math.PI/48),0,rad*Math.sin(k*Math.PI/48));line(p(j),p(j+1))}}}
scene.traverseVisible(o=>{if(!o.isMesh||o.geometry===cyl||o.scale.x>30||o.parent.parent===bay&&o.scale.y<.3)return
m.multiplyMatrices(proj,o.matrixWorld)
if(o.userData.panels){
for(let {poly,tint,light} of o.userData.panels)face(poly.map(p=>project(...p)),tint,light)
return}
let color=o.material.color.clone().convertLinearToSRGB().toArray().map(a=>255*a)
let shape=o.geometry===plate?[[-.5,-.34],[-.34,-.5],[.34,-.5],[.5,-.34],[.5,.34],[.34,.5],[-.34,.5],[-.5,.34]]:[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]
let front=shape.map(([x,y])=>project(x,y,.5)),rear=shape.map(([x,y])=>project(x,y,-.5))
face(front,color,1);face([...rear].reverse(),color,.83)
front.forEach((p,i)=>{let j=(i+1)%front.length;face([p,rear[i],rear[j],front[j]],color,.76+.4*shape[i][1]+.4*shape[j][1])})})
faces.sort((a,b)=>b[0]-a[0]);c.strokeStyle='#08111b44';for(let [,ps,col] of faces){c.fillStyle=col;c.beginPath();for(let p of ps)c.lineTo(...p);c.closePath();c.fill();c.stroke()}
}}}
let current,restoreMode=false,painting=false,prev,history=[]
let ed=$('editor'),cv=$('mask'),ctx=cv.getContext('2d')
function refresh(){
current.preview=null;current.bounds=current.refresh();ctx.clearRect(0,0,cv.width,cv.height);ctx.globalAlpha=1;ctx.putImageData(current.raw,0,0);ctx.fillStyle='rgba(6,13,24,.82)';ctx.fillRect(0,0,cv.width,cv.height);ctx.globalAlpha=1;ctx.drawImage(current.c,0,0)
$('undo').disabled=!history.length}
function keep(){history.push(current.mask.slice());if(history.length>8)history.shift()}
function edit(i){
 $('photoActions').hidden=i<0;$('connect').hidden=i<0||!kit
 index=i;$('direction').value=i;current=i<0?sheet:pics[i];history=[];cv.width=current.w;cv.height=current.h;$('threshold').value=current.t;$('angle').textContent=i<0?'관절용 사진':names[i];refresh();ed.showModal()}
$('threshold').onchange=e=>{keep();current.t=+e.target.value;current.cut(current.t);refresh()}
$('undo').onclick=()=>{if(history.length)current.mask.set(history.pop());refresh()}
$('erase').onclick=()=>{restoreMode=false;$('erase').className='hot';$('restore').className=''}
$('restore').onclick=()=>{restoreMode=true;$('erase').className='';$('restore').className='hot'}
function paint(e){
if(!painting)return
let {width,height,left,top}=cv.getBoundingClientRect(),{w,h,mask}=current,x=(e.clientX-left)*w/width,y=(e.clientY-top)*h/height,R=Math.max(1,+$('radius').value*w/width),[a,b]=prev||[x,y],n=Math.ceil(Math.hypot(a-x,b-y)/R*2)||1
for(let j=1;j<=n;j++){let cx=a+(x-a)*j/n,cy=b+(y-b)*j/n
for(let iy=Math.max(0,Math.floor(cy-R));iy<=Math.min(h-1,cy+R);iy++)
for(let ix=Math.max(0,Math.floor(cx-R));ix<=Math.min(w-1,cx+R);ix++)if((ix-cx)**2+(iy-cy)**2<=R*R)mask[ix+iy*w]=+restoreMode}
prev=[x,y];refresh()}
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);keep();painting=true;prev=null;paint(e)}
cv.onpointermove=paint;cv.onlostpointercapture=()=>painting=false
$('connect').onclick=()=>{connecting=true;ed.close()}
ed.onclose=()=>{
 history=[];current.compiled=null;if(index>=0)face=index
 if(current.rig){
 const next=compile(current,current.rig)
 if(current.bounds.slice(2).some(v=>v<10)||next.slices.slice(0,index<0?14:2).some(s=>!s))current.rig=null
 else current.compiled=next
 }
 rebuild();status();msg('')
 if(connecting){connecting=false;openRig(current,index)}
 current=null;cv.width=cv.height=1
}
$('finish').onclick=()=>ed.close()
$('direction').onchange=e=>{let j=+e.target.value;[pics[index],pics[j]]=[pics[j],pics[index]]
 index=j;$('angle').textContent=names[j]}
$('replace').onchange=e=>{if(e.target.files.length){ed.close();add(e.target,[index])}}
$('remove').onclick=()=>{pics[index]=null;ed.close()}
let skill=0,slash=0
function kill(f){arena.remove(f);foes.splice(foes.indexOf(f),1);kills++;if(kills+foes.length<10)spawn()}
function strike(){if(!playing||done||motor.y||motor.prep||dash>0||skill>0||!motor.act("slash"))return;skill=1.8;slash=.42}
function impact(kind){
 for(let f of [...foes]){
 const dx=f.position.x-me.position.x,dz=f.position.z-me.position.z,d=Math.hypot(dx,dz)
 if(kind==='slash'){if(d<7)kill(f);continue}
 if(d>(kind==='kick'?5.4:4.4)||dx*Math.sin(motor.yaw)+dz*Math.cos(motor.yaw)<d*.38)continue
 f.userData.hp-=kind==='kick'?3:2
 if(f.userData.hp<=0)kill(f)
 else{f.scale.setScalar(.81);f.position.x+=dx*.22;f.position.z+=dz*.22}
 }
}
$('blade').onpointerdown=strike
function draw(t,walk,dt){
 let W=stage.clientWidth,H=stage.clientHeight,d=actorScale
 if(actor.width!==Math.round(W*d)||actor.height!==Math.round(H*d)){actor.width=Math.round(W*d);actor.height=Math.round(H*d)}
 let g=pen;g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,W,H)
 const cfg=me===base&&rigs===mod&&mod.solid()
 stage.classList.toggle('meshView',!!cfg&&!software&&!playing)
 let i=face
 if(playing&&me===custom){
 let a=me.rotation.y-angle,best=-2
 pics.forEach((p,j)=>{let n=Math.cos(a-j*Math.PI/4);if(p&&n>best){best=n;i=j}})
 }
 let bearing=motor.yaw-angle
 let p=pics[i]
 const articulated=me===base||!!kit
 if(!articulated&&!p)return
 let [x,y,w,h]=articulated?[0,0,440,1168]:p.bounds;if(w<1||h<1)return
 let height=Math.min(H*.72,W*.7*h/w),Y=H*.84
 if(playing){let v=me.position.clone().project(cam);Y=(1-v.y)*H/2;height=H*5.8/(cam.position.distanceTo(me.position)*.69)}
 if(articulated&&!playing){
 height=Math.min(height,W*.83,H*(['jump','air'].includes(mode)?.43:mode==='boost'?.59:['fall','break'].includes(mode)?.52:.68))
 if(['fall','break'].includes(mode))height=Math.min(height,W*.66)
 if(innerWidth<=820||innerHeight<=560){height*=.93;Y=H*.755}
 }
 if(me===base&&rigs!==redRig)height*=.91
 if(cfg?.fit?.type==='long'&&!playing)height*=.89
 if(cfg?.fit?.turn&&!playing)height=Math.min(height,W*.65)
 let width=height*w/h
 const altitude=motor.y*height/5.8
 g.save();if(!playing)magnify(g,W,H);g.translate(W/2,Y);g.fillStyle=cfg&&!software?'#0003':'#0007';g.beginPath();g.ellipse(0,0,width*.55,height*.066,0,0,7);g.fill()
 g.translate(0,-altitude)
 if(articulated){
 const seconds=playing?time:previewTime
 const blend=1-Math.exp(-dt*14)
 const enemy=foes[0]
 const aligned=enemy&&Math.cos(Math.atan2(enemy.position.x-me.position.x,enemy.position.z-me.position.z)-me.rotation.y)>.45
 const shooting=!playing?mode==='shoot':aligned&&fire>0&&!motor.action&&motor.guard<.1&&dash<=0
 aim+=(+shooting-aim)*blend
 const kick=shooting?Math.exp(-20*(!playing?seconds%.46:.32-fire)):0
 const delta=bearing-viewIndex*Math.PI/4
 if(Math.cos(delta)<Math.cos(Math.PI/8+.035))viewIndex=(Math.round(bearing*4/Math.PI)%8+8)%8
 const scale=1168/5.8
 const feet=motor.feet.map(f=>{
 const dx=f.x-motor.x,dz=f.z-motor.z
 let px=dx*scale,py=dz*scale*.19
 if(playing){
 const v=new T.Vector3(f.x,0,f.z).project(cam)
 px=v.x*W*.5*1168/height;py=((1-v.y)*H*.5-Y)*1168/height
 }
 return {k:f.k,px,py,pitch:stridePitch(f.u,playing?keys.KeyQ:mode==="back")*motor.pace,lift:f.lift*scale,side:(dx*Math.cos(motor.yaw)-dz*Math.sin(motor.yaw))*scale,forward:(dz*Math.cos(motor.yaw)+dx*Math.sin(motor.yaw))*scale}
 })
 const render=me===base?animate:drawKit
 const solid=cfg?joints=>paintSolid(cfg,joints,g,d,height,playing):null
 const comparing=!playing&&me===base&&rigs===mod&&overlay.active
 render(g,me===base?rigs:kit,height,{...motor.pose(),solid,feet,bearing,index:viewIndex,t:comparing?0:t/1000,aim,recoil:kick,back:playing?keys.KeyQ:mode==='back'})
 if(comparing)overlay.draw(g,height)
 }else{
 g.save()
 if(playing){
 if(dash>0){g.shadowBlur=20;g.shadowColor='#32fff1'}
 g.translate(0,walk?-height*(.05+.025*Math.sin(t*.015)):0);g.rotate((dash>0?.13:walk?.03:0)*Math.sin(t*.008))
 }
 if(motor.action==="break")g.globalAlpha=Math.max(0,1-endTime)
 g.drawImage(p.c,x,y,w,h,-width/2,-height,width,height)
 g.restore()
 }
 const cut=playing?slash:mode==='slash'&&motor.action==='slash'?.42-motor.age:0
 if(cut>0&&cut<.30){
 const side=me===custom&&kit?(kit.views[viewIndex]||kit.main).gear.cut:1
 if(side<0)g.scale(-1,1)
 g.strokeStyle='#e1ffac';g.lineWidth=6;g.shadowBlur=16;g.shadowColor='#adff00';g.beginPath();g.ellipse(0,-height*.38,height*1.4,height*.85,0,cut*20,cut*20+5.5);g.stroke()}
 g.restore()
}
