import {jointFor} from './gear-joint.js'
export function gearMap(canvas,choose){
 let last,img,box
 canvas.onclick=e=>{
  if(!box)return
  const r=canvas.getBoundingClientRect()
  const u=((e.clientX-r.left)*canvas.width/r.width-box.x)/box.w
  const v=((e.clientY-r.top)*canvas.height/r.height-box.y)/box.h
  if(u>=0&&u<=1&&v>=0&&v<=1)choose([u,v])
 }
 return (id,g,fit)=>{
  if(!g){box=null;last=img=null;return}
  const {W,H,rgba}=g.shape.skin
  const {pivot,w:mw,h:mh}=jointFor(id,g,fit)
  const sc=Math.min(510/mw,250/mh),w=mw*sc,h=mh*sc,x=(560-w)/2,y=(300-h)/2
  box={x,y,w,h}
  if(last!==rgba){
   img=document.createElement('canvas');img.width=W;img.height=H
   img.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba),W,H),0,0)
   last=rgba
  }
  const c=canvas.getContext('2d')
  c.clearRect(0,0,560,300);c.save();c.beginPath()
  for(const path of g.shape.paths){
   path.forEach(([u,v],i)=>c[i?'lineTo':'moveTo'](x+u*w/1000,y+v*h/1000))
   c.closePath()
  }
  c.clip('evenodd');c.drawImage(img,x,y,w,h);c.restore()
  c.beginPath();c.arc(x+pivot[0]*w,y+pivot[1]*h,11,0,2*Math.PI)
  c.strokeStyle='#081719';c.lineWidth=8;c.stroke()
  c.strokeStyle='#bcfa59';c.lineWidth=4;c.stroke()
 }
}
