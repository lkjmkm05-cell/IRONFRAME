const bound=(n,max)=>Math.max(-max,Math.min(max,n))
export function zoom(canvas,stage=false){
 const box=document.createElement('div'),bar=document.createElement('div')
 const host=stage?canvas.parentElement:box
 if(!stage){
  box.className='photoZoom'
  canvas.before(box);box.append(canvas)
 }
 bar.className=stage?'stageZoom':'zoomBar'
 bar.innerHTML='<button type="button" aria-label="축소">−</button><button type="button" aria-label="확대 초기화">1×</button><button type="button" aria-label="확대">＋</button>'+(stage?'':'<button type="button" aria-pressed="false">이동</button>')
 if(stage)canvas.after(bar)
 else box.after(bar)
 const [minus,home,plus,pan]=bar.children
 let resetInspect
 if(stage){
  const inspect=document.createElement('button')
  inspect.type='button';inspect.className='inspect'
  function toggle(on){
   host.classList.toggle('inspectModel',on)
   inspect.textContent=on?'동작 표시':'동작 숨김'
   inspect.setAttribute('aria-pressed',String(on))
  }
  resetInspect=()=>toggle(false)
  resetInspect()
  inspect.onclick=()=>toggle(!host.classList.contains('inspectModel'))
  bar.append(inspect)
 }
 let level=1,x=0,y=0,moving=false,origin
 function render(){
  x=bound(x,canvas.clientWidth*(level-1)/2)
  y=bound(y,canvas.clientHeight*(level-1)/2)
  if(!stage)canvas.style.transform=level===1?'':`translate(${x}px,${y}px) scale(${level})`
  if(stage){
   host.classList.toggle('magnified',level>1)
   if(level===1)resetInspect()
  }
  home.textContent=level+'×'
  minus.disabled=level===1;plus.disabled=level===4
  if(pan){
   if(level===1)moving=false
   pan.disabled=level===1;pan.setAttribute('aria-pressed',moving)
   box.classList.toggle('moving',moving)
  }
 }
 function change(next){
  x*=next/level;y*=next/level;level=next;render()
 }
 minus.onclick=()=>change(Math.max(1,level-1))
 plus.onclick=()=>change(Math.min(4,level+1))
 home.onclick=()=>change(1)
 if(pan)pan.onclick=()=>{moving=!moving;render()}
 host.addEventListener('pointerdown',e=>{
  if(level===1||(!stage&&!moving)||e.target!==canvas||!e.isPrimary||document.body.classList.contains('play'))return
  e.stopPropagation();host.setPointerCapture(e.pointerId)
  origin=[e.pointerId,e.clientX-x,e.clientY-y]
 },true)
 host.addEventListener('pointermove',e=>{
  if(origin?.[0]!==e.pointerId)return
  e.stopPropagation();x=e.clientX-origin[1];y=e.clientY-origin[2];render()
 },true)
 host.addEventListener('lostpointercapture',e=>{if(origin?.[0]===e.pointerId)origin=null})
 canvas.closest('dialog')?.addEventListener('close',home.onclick)
 window.addEventListener('resize',render)
 render()
 return (ctx,w,h)=>{
  if(level===1)return
  ctx.translate(w/2+x,h/2+y);ctx.scale(level,level);ctx.translate(-w/2,-h/2)
 }
}
