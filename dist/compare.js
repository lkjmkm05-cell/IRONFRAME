// Keep a single reduced, background-removed front view alongside the build.
// Coordinates are in rig units relative to the floor and torso axis.
export function comparisonBounds(m,bounds){
 const [x,y,w,h]=bounds,s=964/(m.floor-m.neck)
 return [(x-m.x)*s,(y-m.floor)*s,w*s,h*s]
}
export function referencePhoto({p,m}){
 const [x,y,w,h]=p.bounds
 const canvas=document.createElement('canvas'),s=Math.min(1,480/Math.max(w,h))
 canvas.width=Math.max(1,Math.round(w*s));canvas.height=Math.max(1,Math.round(h*s))
 const g=canvas.getContext('2d')
 g.drawImage(p.c,x,y,w,h,0,0,canvas.width,canvas.height)
 return {pixels:g.getImageData(0,0,canvas.width,canvas.height),bounds:comparisonBounds(m,p.bounds)}
}
export function comparison(toggle,slider,output,front){
 let active=false,ref,canvas
 function set(on){
  active=on
  toggle.setAttribute('aria-pressed',on)
  toggle.textContent=on?'비교 종료':'원본 겹치기'
  slider.parentElement.hidden=!on
 }
 toggle.onclick=()=>{set(!active);if(active)front()}
 slider.oninput=()=>{output.textContent=slider.value+'%'}
 set(false)
 return {
  stop:()=>set(false),
  update(next){
   toggle.parentElement.hidden=!next
   if(next!==ref){ref=next;canvas=null;set(false)}
  },
  draw(g,height){
   if(!active||!ref)return
   if(!canvas){
    canvas=document.createElement('canvas')
    canvas.width=ref.pixels.width;canvas.height=ref.pixels.height
    canvas.getContext('2d').putImageData(ref.pixels,0,0)
   }
   g.save();g.scale(height/1168,height/1168)
   g.globalAlpha=Number(slider.value)/100
   g.drawImage(canvas,...ref.bounds);g.restore()
  },
  get active(){return active}
 }
}
