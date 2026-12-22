import {cut} from './source-fit.js'
import {photo as scan} from './scan.js'
import {photoOptions} from './photo-policy.js'
import {photoMesh} from './photo-mesh.js'
import {raster} from './solid-view.js'
import {Group} from './t.js'
export function renderPortrait(parts,angle,size){
 const group=new Group()
 for(const {name,shape} of parts){
  const head=name==='head',m=photoMesh(name,0,{shape,preview:true},...(head?[137,144,145]:[245,201,175]))
  if(head)m.position.set(0,10,29)
  group.add(m)
 }
 group.position.y=585;group.rotation.y=angle;group.rotation.x=.09
 const data=raster(group,size)(422)
 for(const m of group.children){m.geometry.dispose();m.material.map.dispose();m.material.dispose()}
 return data
}

// Trace in original image coordinates, including narrow fins and cutouts.
// Brush strokes are never baked into the photographed pixels.
export function portraitCut(p,points,name){
 const part=cut(p,points,name)
 if(!part)return
 const {shape}=photoOptions(name,part)
 return {...part,shape:{...shape,style:'source'}}
}
export function bindTemplate(apply){
 const $=id=>document.getElementById(id),dialog=$('upperFit')
 const source=$('upperSource'),result=$('upperResult'),target=$('upperTrace'),slot=$('upperSlot')
 let p,parts=[],paths,token=0
 $('upperOpen').onclick=()=>dialog.showModal()
 $('upperClose').onclick=()=>dialog.close()
 function render(){
  const ctx=result.getContext('2d')
  ctx.clearRect(0,0,480,480)
  if(parts.length)ctx.putImageData(new ImageData(renderPortrait(parts,+$('upperAngle').value*Math.PI/180,480),480,480),0,0)
 }
 function update(){
  if(!p)return
  const g=source.getContext('2d')
  g.putImageData(p.raw,0,0)
  parts=[]
  for(const name of ['head','chest']){
   const pts=paths[name],size=p.w/110
   g.strokeStyle=g.fillStyle=name==='head'?'#ffcd49':'#abff68'
   g.lineWidth=size*.7;g.beginPath()
   pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))
   if(pts.length>2)g.closePath()
   g.stroke()
   for(const [x,y] of pts)g.fillRect(x-size,y-size,size*2,size*2)
   const part=portraitCut(p,pts,name)
   if(part)parts.push(part)
  }
  const ready=slot.value?parts.some(o=>o.name===slot.value):parts.length===2
  $('upperApply').disabled=!ready
  $('upperHint').textContent='머리 '+paths.head.length+'점 · 가슴 '+paths.chest.length+'점 — '+(ready?'회전해서 확인한 뒤 적용해 줘.':'교체할 부품의 외곽을 따라 세 곳 이상 눌러 줘.')
  render()
 }
 source.onclick=e=>{
  if(!p)return
  const b=source.getBoundingClientRect()
  paths[target.value].push([(e.clientX-b.left)*p.w/b.width,(e.clientY-b.top)*p.h/b.height])
  update()
 }
 $('upperUndo').onclick=()=>{if(p){paths[target.value].pop();update()}}
 $('upperClear').onclick=()=>{if(p){paths[target.value]=[];update()}}
 slot.onchange=()=>{if(slot.value)target.value=slot.value;update()}
 $('upperAngle').oninput=render
 $('upperFile').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  const id=++token,url=URL.createObjectURL(file)
  $('upperApply').disabled=true;p=null;parts=[];render()
  try{
   const img=new Image();img.src=url;await img.decode()
   if(id!==token)return
   p=scan(img,'portrait')
   source.width=p.w;source.height=p.h
   paths={head:[],chest:[]}
   target.value=slot.value||'head'
   $('upperAngle').value='0'
   update()
  }catch{$('upperHint').textContent='사진을 읽지 못했어. 다른 이미지를 골라 줘.'}
  finally{URL.revokeObjectURL(url);e.target.value=''}
 }
 $('upperApply').onclick=()=>{
  if(!parts.length||$('upperApply').disabled)return
  dialog.close();apply(parts.filter(o=>!slot.value||o.name===slot.value))
  document.querySelector('#motion [data-move=idle]').click()
  $('stage').scrollIntoView({block:'start'})
 }
}
