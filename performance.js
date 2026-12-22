// Sampling uses elapsed wall time, independent of the physics time cap.
export class Quality {
 constructor(mode='auto'){this.set(mode)}
 set(mode){
  this.mode=['auto','eco','high'].includes(mode)?mode:'auto'
  this.level=this.mode==='eco'?2:0
  this.reset()
 }
 reset(){this.ms=0;this.frames=0;this.slow=0;this.fast=0}
 sample(dt){
  if(dt<=0||dt>250){this.reset();return}
  this.ms+=dt;this.frames++
  if(this.ms<1000)return
  const fps=Math.round(1000*this.frames/this.ms)
  this.ms=this.frames=0
  if(this.mode==='auto'){
   this.slow=fps<43?this.slow+1:0
   this.fast=fps>=56?this.fast+1:0
   if(this.slow>=2&&this.level<2){this.level++;this.reset()}
   if(this.fast>=8&&this.level>0){this.level--;this.reset()}
  }
  return fps
 }
 scale(dpr){
  return {world:Math.min(dpr,[1.6,1.2,.85][this.level]),actor:Math.min(dpr,[2,1.5,1][this.level])}
 }
}
export function thumbnail(p){
 if(p.preview)return p.preview
 const c=document.createElement('canvas'),s=Math.min(1,160/Math.max(p.w,p.h))
 c.width=Math.max(1,Math.round(p.w*s));c.height=Math.max(1,Math.round(p.h*s))
 c.getContext('2d').drawImage(p.c,0,0,c.width,c.height)
 return p.preview=c.toDataURL('image/webp',.81)
}
