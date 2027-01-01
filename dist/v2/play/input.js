// Pointer IDs stay independent so a second thumb can strike without
// cancelling movement. All held inputs are cleared on focus loss.
export function controls({fight,active,pause}){
  const keys=new Set(),held=new Map(),pad=document.getElementById('pad')
  const thumb=document.getElementById('thumb'),buttons=[...document.querySelectorAll('[data-strike]')]
  let pointer=null,x=0,z=0
  function set(x1,z1){
    x=x1;z=z1
    thumb.style.transform='translate('+x*62+'%,'+z*62+'%)'
    pad.classList.toggle('pressed',!!(x||z))
  }
  function move(e){
    if(e.pointerId!==pointer)return
    const b=pad.getBoundingClientRect(),dx=e.clientX-b.left-b.width*.5,dz=e.clientY-b.top-b.height*.5
    const m=Math.max(b.width*.30,Math.hypot(dx,dz))
    set(dx/m,dz/m)
  }
  pad.addEventListener('pointerdown',e=>{
    if(!active()||pointer!==null)return
    e.preventDefault()
    pointer=e.pointerId;pad.setPointerCapture(pointer);move(e)
  })
  pad.addEventListener('pointermove',move)
  function release(e){
    if(e.pointerId===pointer){pointer=null;set(0,0)}
    held.delete(e.pointerId);mark()
  }
  function mark(){
    const a=[...held.values()]
    for(const b of buttons)b.classList.toggle('pressed',a.includes(b.dataset.strike))
  }
  for(const b of buttons){
    b.addEventListener('pointerdown',e=>{
      if(!active())return
      e.preventDefault()
      held.set(e.pointerId,b.dataset.strike);mark()
      b.setPointerCapture(e.pointerId)
      fight().request(b.dataset.strike)
    })
    b.addEventListener('click',e=>{if(!e.detail&&active())fight().request(b.dataset.strike)})
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(event,release)
  const action={KeyJ:'punch',KeyK:'kick',KeyL:'block'}
  const movement=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
  window.addEventListener('keydown',e=>{
    if(e.code==='Escape'||e.code==='KeyP'){
      if(!e.repeat)pause()
      return
    }
    if(!active()||e.ctrlKey||e.metaKey||e.altKey)return
    const kind=action[e.code]
    if(!kind&&!movement.includes(e.code))return
    e.preventDefault()
    if(e.repeat)return
    keys.add(e.code)
    if(kind){held.set(e.code,kind);mark();fight().request(kind)}
  })
  window.addEventListener('keyup',e=>{keys.delete(e.code);held.delete(e.code);mark()})
  function clear(){
    keys.clear();held.clear();mark();pointer=null;set(0,0)
    if(fight())fight().queued=null
  }
  function read(){
    const pressed=(k,a)=>+(keys.has(k)||keys.has(a))
    return {x:x+pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft'),
      z:z+pressed('KeyS','ArrowDown')-pressed('KeyW','ArrowUp'),
      attack:Array.from(held.values()).filter(k=>k!=='block').at(-1),block:[...held.values()].includes('block')}
  }
  return {clear,read}
}
