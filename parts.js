import {surface} from './surface.js'
import {isolate,outline} from './contour.js'
import {setShape,panels} from './directions.js'
export const labels={head:'머리',chest:'가슴',core:'복부',belt:'허리',cap:'어깨',upper:'위팔',lower:'아래팔',fist:'손',thigh:'허벅지',shin:'종아리',foot:'발',pack:'날개',blade:'검'}
export const paired=new Set(['cap','upper','lower','fist','thigh','shin','foot','blade'])
export const groups={팔:['cap','upper','lower','fist'],다리:['thigh','shin','foot'],몸통:['chest','core','belt']}
export function accepts(name,k,names,side){
 return names.has(name)&&(!side||!k||k===side)
}
// Merge only the supplied sockets. Do not mirror a replacement into a different view.
export function patchParts(config,views,defaults,side){
 const next={...config}
 for(const [view,list] of Object.entries(views))for(const {name,k,shape} of list){
  const ids=!paired.has(name)?[name]:k||side?[name+(k||side)]:[name+'1',name+'-1']
  for(const id of ids){
   const old=next[id]||defaults
   next[id]=setShape(+view?old:{...old,texture:null,color:null},+view,shape)
  }
 }
 return next
}
// A single isolated piece does not require a torso or leg detector.
export function singlePart(p,name,side,index){
 const [x,y,w,h]=p.bounds
 if(w<4||h<4)return []
 const scale=Math.min(1,200/Math.max(w,h)),W=Math.ceil(w*scale),H=Math.ceil(h*scale)
 const bits=new Uint8Array(W*H),data=new Uint8ClampedArray(W*H*4)
 for(let i=0;i<bits.length;i++){
  const j=(y+Math.floor((i/W|0)*h/H))*p.w+x+Math.floor(i%W*w/W)
  bits[i]=p.mask[j]
  data.set(p.raw.data.subarray(4*j,4*j+4),4*i)
 }
 const mask=isolate(bits,W,H,false,true),shape=outline(mask,W,H)
 if(!shape)return []
 const flip=index===0&&paired.has(name)&&side===1
 shape.panels=panels(mask,{data,width:W,height:H},shape,flip,outline)
 surface(mask,{data,width:W},shape,flip,160,{data:p.raw.data,width:p.w,mask:p.mask,x,y,sx:w/W,sy:h/H})
 if(flip)shape.paths=shape.paths.map(path=>path.map(([u,v])=>[1000-u,v]))
 return [{name,k:paired.has(name)?side:0,shape}]
}
