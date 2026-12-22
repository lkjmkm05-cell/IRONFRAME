import {singlePart} from '../dist/parts.js'
function plate(w,h,color){
 const data=new Uint8ClampedArray(w*h*4),mask=new Uint8Array(w*h)
 for(let j=0;j<w*h;j++){
  const x=j%w/w,y=(j/w|0)/h
  if(Math.abs(x-.5)>.38+.12*Math.sin(y*Math.PI))continue
  mask[j]=1;data.set([...color,255],j*4)
 }
 return {shape:singlePart({w,h,mask,raw:{data},bounds:[0,0,w,h]},'chest',0,0)[0].shape}
}
const white=[181,190,199],blue=[47,104,173]
const cfg={photoOnly:true,head:plate(75,96,white),chest:plate(140,108,blue),core:plate(80,80,[54,74,87]),belt:plate(150,80,white)}
cfg.chest.shape.sourceSize=[300,236]
for(const k of [-1,1])for(const [n,w,h] of [['cap',150,104],['upper',69,120],['lower',75,130],['fist',70,70],['thigh',100,190],['shin',110,220],['foot',110,70]])cfg[n+k]=plate(w,h,n==='cap'||n==='foot'?blue:white)
export function fixture(){return structuredClone({...cfg,fit:{torso:360,leg:530,arm:162,span:148}})}
