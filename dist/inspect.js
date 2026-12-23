import {photographed} from './photo-policy.js'
import {faceMode,fittedFace} from './face-fit.js'
import {headPaint} from './swept-head.js'
import {curved} from './curved.js'
import {Group,Box3,Vector3} from './t.js'
import {forge} from './forge.js'
import {raster} from './solid-view.js'
const $=id=>document.getElementById(id)
const controls=[
 ['match','사진 윤곽 반영',0,140],['skull','뒤통수 깊이',68,143],
 ['jaw','턱 돌출',72,133],['ridge','가슴 중앙',92,138],['flare','가슴 양옆',82,128],['maskWidth','얼굴 폭',78,125],['finLength','뒤 장식 길이',78,132],['antenna','안테나 폭',62,138],['lensSize','렌즈 크기',68,115],['lensOffset','렌즈 위치',-42,42],['prow','흉갑 앞길이',80,125],['detailDepth','얇은 장식 보정',0,100]
]
// Use the exact same geometry as the training rig. Cache it while orbiting.
export function bench(cfg,size=384){
 const off={series:'off'},data={photoOnly:cfg.photoOnly,preview:true,fit:cfg.fit,head:cfg.head,chest:cfg.chest,core:off,belt:off,pack:off}
 for(const name of ['cap','upper','lower','fist','blade','thigh','shin','foot'])for(const k of [1,-1])data[name+k]=off
 const unit=forge(data),root=new Group(),orbit=new Group()
 root.position.y=565;root.add(orbit);orbit.add(unit.root)
 const {head,chest}=unit.pieces
 for(const o of [head,chest])if(o)o.position.set(o.userData.dx,(o===head?(cfg.head?.shape?.skin?10:18):0)-o.userData.dy,o===head?29:0)
 const paint=raster(root,size)
 let prev,span
 function draw(yaw,tilt,focus){
  if(prev!==focus){
   prev=focus
   const box=new Box3()
   for(const o of [head,chest])if(o){
    o.visible=!focus||focus===o.name
    if(o.visible){
     o.geometry.computeBoundingBox()
     o.updateMatrix()
     box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrix))
    }
   }
   unit.root.position.copy(box.getCenter(new Vector3())).negate()
   const s=box.getSize(new Vector3())
   span=Math.max(s.x,s.y,s.z)*1.32
  }
  orbit.rotation.set(tilt,yaw,0,'XYZ')
  return paint(span)
 }
 return {draw,dispose:unit.dispose}
}
export function inspection(read,apply){
 const dialog=$('volumeLab'),cv=$('volumeCanvas')
 let draft,cache,frame,origin
 const fields=[]
 function refresh(rebuild=false){
  if(rebuild&&cache){cache.dispose();cache=null}
  if(frame)return
  frame=requestAnimationFrame(()=>{
   frame=0
   if(!dialog.open)return
   const cfg=read()
   if(!cache)cache=bench({...cfg,fit:{...cfg.fit,volume:draft}},cv.width)
   const rad=Math.PI/180
   const pixels=cache.draw(+$('orbitYaw').value*rad,+$('orbitPitch').value*rad,$('volumeFocus').value)
   cv.getContext('2d').putImageData(new ImageData(pixels,cv.width,cv.height),0,0)
  })
 }
 for(const [key,label,min,max] of controls){
  const row=document.createElement('div'),input=document.createElement('input'),output=document.createElement('output')
  input.type='range';input.min=min;input.max=max;input.setAttribute('aria-label',label)
  input.oninput=()=>{draft[key]=+input.value;output.textContent=input.value+(key==='lensOffset'?'°':'%');refresh(true)}
  row.append(label,input,output);$('volumeFields').append(row);fields.push({key,input,output,row})
 }
 const paints=[]
 for(const [key,label,index] of [['browColor','이마 장갑',1],['eyeColor','눈',4],['portColor','센서',3]]){
  const input=document.createElement('input'),box=document.createElement('div')
  input.type='color';input.setAttribute('aria-label',label+' 색상')
  input.oninput=()=>{draft[key]=input.value;refresh(true)}
  box.append(input,label);$('headColors').append(box);paints.push({key,index,input,box})
 }
 $('autoHeadColors').onclick=()=>{
  for(const {key} of paints)delete draft[key]
  populate(draft)
 }
 const pipeButton=$('facePipes')
 pipeButton.onclick=()=>{
  draft.pipes=!(draft.pipes??!!read().head?.shape?.skin?.template?.mono)
  populate(draft)
 }
 function populate(values){
  draft={...values}
  const cfg=read()
  const original=photographed('head',cfg.head)
  const swept=!original&&!!cfg.head?.shape?.skin&&curved(cfg.head)
  const face=!original&&!swept&&fittedFace(cfg.head,draft),mono=face&&faceMode(cfg.head)==='round'
  pipeButton.hidden=!mono
  const pipes=draft.pipes??!!cfg.head?.shape?.skin?.template?.mono
  pipeButton.setAttribute('aria-pressed',pipes)
  pipeButton.textContent='볼 배관 · '+(pipes?'켜짐':'꺼짐')
  $('headPaint').hidden=!(swept||face)
  if(swept||face){
   const {rgba}=swept?headPaint(cfg.head.shape.skin,draft):face
   for(const {index,input,box} of paints){
    box.hidden=!swept&&index!==4
    input.value='#'+Array.from(rgba.slice(index*4,index*4+3),v=>v.toString(16).padStart(2,'0')).join('')
   }
  }
  const active={detailDepth:original,prow:photographed("chest",cfg.chest),maskWidth:original||face||swept,finLength:swept,antenna:face&&!mono,lensSize:mono,lensOffset:mono}
  for(const {key,input,output,row} of fields){
   if(key in active){
    row.hidden=!active[key];input.disabled=!active[key]
    input.value=draft[key]??(key==='lensOffset'?0:100)
    output.textContent=input.value+(key==='lensOffset'?'°':'%')
    continue
   }
   input.value=draft[key]??100;output.textContent=input.value+'%'
   input.disabled=!(key==='match'?cfg.head?.shape?.skin||cfg.chest?.shape?.skin:cfg[['jaw','skull'].includes(key)?'head':'chest']?.shape?.skin)
  }
  refresh(true)
 }
 function view(y,p){
  $('orbitYaw').value=y;$('orbitPitch').value=p;refresh()
 }
 $('volumeOpen').onclick=()=>{
  dialog.showModal()
  const cfg=read(),a=cfg.fit.edges||{}
  const sides=[2,6].filter(i=>a.head?.[i]||a.chest?.[i]||cfg.head?.views?.[i]?.skin||cfg.chest?.views?.[i]?.skin)
  $('volumeHint').textContent=[sides.length?'측면 '+sides.length+'장':'측면 자료 없음',cfg.fit.plan?'윗면 반영':'윗면 자료 없음','드래그로 회전'].join(' · ')
  $('volumeFocus').value='';view(44,9);populate(cfg.fit.volume)
 }
 $('volumeFocus').onchange=()=>refresh()
 for(const id of ['orbitYaw','orbitPitch'])$(id).oninput=()=>refresh()
 $('volumeViews').onclick=e=>{if(e.target.dataset.angle)view(...e.target.dataset.angle.split(','))}
 cv.onpointerdown=e=>{
  if(!e.isPrimary)return
  cv.setPointerCapture(e.pointerId);origin=[e.clientX,e.clientY,+$('orbitYaw').value,+$('orbitPitch').value]
 }
 cv.onpointermove=e=>{
  if(!origin||!cv.hasPointerCapture(e.pointerId))return
  const [x,y,a,b]=origin
  view(((a+(e.clientX-x)*270/cv.clientWidth+5400+180)%360)-180,b+(e.clientY-y)*120/cv.clientHeight)
 }
 cv.onlostpointercapture=()=>origin=null
 $('volumeReset').onclick=()=>populate({})
 $('volumeCancel').onclick=()=>dialog.close()
 $('volumeSave').onclick=()=>{apply(draft);dialog.close()}
 dialog.onclose=()=>{cache?.dispose();cache=null;origin=null}
}
