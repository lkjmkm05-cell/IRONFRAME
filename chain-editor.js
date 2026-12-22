import {jointFor} from './gear-joint.js'
import {createLink,descendants,roots} from './chains.js'
import {mounts} from './region.js'
import {singlePart} from './parts.js'
import {photo} from './scan.js'
const fields={size:['길이',25,850],x:['좌우',-450,450],y:['상하',-450,450],z:['앞뒤',-450,450],angle:['기본 각도',-180,180],range:['회전 폭',-160,160],phase:['위상차',0,360]}
const $=id=>document.getElementById('chain'+id)
export function chainEditor(read,commit,notify){
 const list=()=>read().links||[],active=()=>list().find(n=>n.id===id)
 let id,point='pivot',box,drag,lastSkin,img
 const cv=$('Map'),controls={}
 function save(nodes,token,remove){
  commit(nodes,token,remove);show()
 }
 function patch(data,token){
  if(active())save(list().map(n=>n.id===id?{...n,...data}:n),token&&id+token)
 }
 function add(shape,gearKey){
  const node=createLink(list(),shape,active()?.id||'chest')
  if(gearKey){
   const g=read().gear[gearKey]
   const {parent,x,y,z,w,h,pivot}=jointFor(gearKey,g,read().fit)
   Object.assign(node,{name:mounts[gearKey],parent,pivot,size:Math.max(w,h),angle:g.angle||0,x,y,z,motion:'fixed'})
  }
  id=node.id;point='pivot';save([...list(),node],null,gearKey)
  notify('관절을 추가했어. 회전 중심과 연결 대상을 확인한 뒤 조립 저장을 눌러 줘.')
 }
 function options(el,items,key){
  el.replaceChildren(...items.map(([k,title])=>new Option(title,k)))
  el.value=items.some(([k])=>k===key)?key:items[0]?.[0]||''
 }
 function paint(n){
  const {W,H,rgba}=n.shape.skin
  const sc=Math.min(504/W,300/H),w=W*sc,h=H*sc,x=(560-w)/2,y=(350-h)/2
  box={x,y,w,h}
  const g=cv.getContext('2d')
  if(lastSkin!==rgba){
   img=document.createElement('canvas');img.width=W;img.height=H
   img.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba),W,H),0,0)
   lastSkin=rgba
  }
  g.clearRect(0,0,560,350);g.save();g.beginPath()
  for(const path of n.shape.paths){
   path.forEach(([u,v],i)=>g[i?'lineTo':'moveTo'](x+u*w/1000,y+v*h/1000))
   g.closePath()
  }
  g.clip('evenodd');g.drawImage(img,x,y,w,h);g.restore()
  const at=k=>[x+n[k][0]*w,y+n[k][1]*h]
  g.beginPath();g.moveTo(...at('pivot'));g.lineTo(...at('tip'));g.strokeStyle='#fff';g.lineWidth=3;g.stroke()
  for(const k of ['tip','pivot']){
   g.beginPath();g.arc(...at(k),k===point?14:10,0,Math.PI*2)
   g.fillStyle=k==='pivot'?'#bcfa59':'#63d9ff';g.fill();g.strokeStyle='#071117';g.stroke()
  }
 }
 function show(){
  $('Bay').hidden=!read().fit
  if(!read().fit)return
  const gear=Object.keys(read().gear||{}).filter(k=>mounts[k])
  $('Import').hidden=!gear.length
  options($('Gear'),gear.map(k=>[k,mounts[k]]),$('Gear').value)
  $('Count').textContent=list().length+'개'
  $('Form').hidden=!list().length
  if(!list().length){id=null;lastSkin=img=null;return}
  if(!active())id=list()[0].id
  const n=active(),blocked=descendants(list(),id)
  const items=list().map(o=>[o.id,o.name+' · '+o.id.slice(4)])
  options($('Part'),items,id)
  options($('Parent'),[...Object.entries(roots),...items.filter(([k])=>!blocked.has(k))],n.parent)
  $('Title').value=n.name;$('Axis').value=n.axis;$('Motion').value=n.motion
  $('Remove').textContent=blocked.size===1?'부품 삭제':'연결된 부품 포함 '+blocked.size+'개 삭제'
  for(const [k,[label]] of Object.entries(fields)){
   const {row,input,value}=controls[k]
   input.value=n[k];value.textContent=n[k]+(['angle','phase','range'].includes(k)?'°':'')
   row.hidden=k==='phase'&&!['sway','wing','stride'].includes(n.motion)||k==='range'&&n.motion==='fixed'
  }
  $('Pivot').setAttribute('aria-pressed',point==='pivot')
  $('Tip').setAttribute('aria-pressed',point==='tip')
  paint(n)
 }
 for(const [k,[label,min,max]] of Object.entries(fields)){
  const row=document.createElement('label'),input=document.createElement('input'),value=document.createElement('output')
  row.textContent=label;input.type='range';input.min=min;input.max=max
  row.append(input,value);$('Fields').append(row);controls[k]={row,input,value}
  input.oninput=()=>patch({[k]:+input.value},k)
 }
 $('Part').onchange=e=>{id=e.target.value;show()}
 $('Parent').onchange=e=>{
  const parent=e.target.value
  if(!descendants(list(),id).has(parent))patch({parent,x:0,y:0,z:0})
 }
 $('Title').onchange=e=>patch({name:e.target.value.trim()||active().name})
 $('Axis').onchange=e=>patch({axis:e.target.value})
 $('Motion').onchange=e=>patch({motion:e.target.value})
 $('Copy').onclick=()=>{
  const n=active(),key=createLink(list(),n.shape).id
  id=key;save([...list(),{...n,id:key,name:n.name+' 복사',x:Math.min(450,n.x+25)}])
 }
 $('Remove').onclick=()=>{
  const drop=descendants(list(),id)
  if(drop.size>1&&!confirm('이 부품과 연결된 하위 부품까지 총 '+drop.size+'개를 삭제할까?'))return
  save(list().filter(n=>!drop.has(n.id)))
 }
 $('Move').onclick=()=>{
  const k=$('Gear').value,g=read().gear?.[k]
  if(g)add(g.shape,k)
 }
 $('Upload').onclick=()=>$('File').click()
 $('File').onchange=async e=>{
  const input=e.target,file=input.files[0],cfg=read(),key=id
  if(!file)return
  const url=URL.createObjectURL(file)
  try{
   const im=new Image();im.src=url;await im.decode()
   if(cfg!==read()||key!==id)return notify('편집 대상이 바뀌었어. 부품을 다시 선택해 줘.')
   const shape=singlePart(photo(im,'link'),'pack',0,0)[0]?.shape
   if(!shape?.skin)throw Error()
   add(shape)
  }catch{notify('부품 윤곽을 찾지 못했어. 배경과 구분되는 단독 사진을 선택해 줘.')}
  finally{URL.revokeObjectURL(url);input.value=''}
 }
 $('Pivot').onclick=()=>{point='pivot';show()}
 $('Tip').onclick=()=>{point='tip';show()}
 function locate(e){
  const b=cv.getBoundingClientRect(),clamp=x=>Math.max(0,Math.min(1,x))
  return [clamp(((e.clientX-b.left)*560/b.width-box.x)/box.w),clamp(((e.clientY-b.top)*350/b.height-box.y)/box.h)]
 }
 cv.onpointerdown=e=>{if(e.isPrimary){drag=e.pointerId;cv.setPointerCapture(drag);cv.onpointermove(e)}}
 cv.onpointermove=e=>{if(drag===e.pointerId)paint({...active(),[point]:locate(e)})}
 cv.onpointerup=e=>{if(drag===e.pointerId){drag=null;patch({[point]:locate(e)})}}
 cv.onpointercancel=()=>{drag=null;show()}
 return show
}
