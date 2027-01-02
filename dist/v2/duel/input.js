// Every control is held by a pointer ID or a key code. Releasing one source
// never affects another, so a second thumb can act while the first one steers.
const keys={KeyW:'up',ArrowUp:'up',KeyS:'down',ArrowDown:'down',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',
  Space:'boost',ShiftLeft:'step',ShiftRight:'step',KeyL:'guard',KeyJ:'fire',KeyK:'melee',KeyI:'awaken'}
const actions=['boost','step','fire','melee','awaken']

export class InputState {
  constructor(){this.clear()}
  clear(){this.held=new Map();this.pressed=[];this.pointer=null;this.sx=this.sz=0}
  on(control){return [...this.held.values()].includes(control)}
  hold(source,control){
    if(this.held.has(source))return
    if(actions.includes(control)&&!this.on(control))this.pressed.push(control)
    this.held.set(source,control)
  }
  release(source){
    this.held.delete(source)
    if(source===this.pointer){this.pointer=null;this.sx=this.sz=0}
  }
  stickDown(pointer){
    if(this.pointer!==null)return false
    this.pointer=pointer
    return true
  }
  stickMove(pointer,x,z){if(pointer===this.pointer){this.sx=x;this.sz=z}}
  get x(){return this.sx+this.on('right')-this.on('left')}
  get z(){return this.sz+this.on('down')-this.on('up')}
  // A press waits here until a combat tick collects it.
  take(){
    const pressed=this.pressed
    this.pressed=[]
    return {x:this.x,z:this.z,boost:this.on('boost'),guard:this.on('guard'),pressed}
  }
}

export function bindInput({pad,thumb,buttons,active,pause}){
  const state=new InputState()
  function show(){
    thumb.style.transform='translate('+state.sx*62+'%,'+state.sz*62+'%)'
    pad.classList.toggle('pressed',state.pointer!==null)
    for(const b of buttons)b.classList.toggle('pressed',state.on(b.dataset.control))
  }
  // The stick is anchored: its centre never follows the finger.
  function steer(e){
    const b=pad.getBoundingClientRect(),dx=e.clientX-b.left-b.width/2,dz=e.clientY-b.top-b.height/2
    const reach=Math.max(b.width*.3,Math.hypot(dx,dz))
    state.stickMove(e.pointerId,dx/reach,dz/reach)
    show()
  }
  pad.addEventListener('pointerdown',e=>{
    if(!active()||!state.stickDown(e.pointerId))return
    e.preventDefault()
    pad.setPointerCapture(e.pointerId)
    steer(e)
  })
  pad.addEventListener('pointermove',steer)
  for(const b of buttons)b.addEventListener('pointerdown',e=>{
    if(!active())return
    e.preventDefault()
    b.setPointerCapture(e.pointerId)
    state.hold(e.pointerId,b.dataset.control);show()
  })
  for(const type of ['pointerup','pointercancel','lostpointercapture'])
    window.addEventListener(type,e=>{state.release(e.pointerId);show()})
  window.addEventListener('keydown',e=>{
    if(e.code==='Escape'||e.code==='KeyP'){if(!e.repeat)pause();return}
    if(!active()||e.ctrlKey||e.metaKey||e.altKey||!keys[e.code])return
    e.preventDefault()
    if(!e.repeat)state.hold(e.code,keys[e.code])
    show()
  })
  window.addEventListener('keyup',e=>{state.release(e.code);show()})
  return {take:()=>state.take(),clear(){state.clear();show()}}
}
