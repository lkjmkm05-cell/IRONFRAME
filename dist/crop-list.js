import {shells} from './silhouette.js'
import {labels,paired} from './parts.js'
export const sockets=['head','chest','cap','core','belt','upper','lower','fist','thigh','shin','foot'].flatMap(name=>
 (paired.has(name)?[1,-1]:[0]).map(k=>({name,k,key:name+(k||''),label:(k===1?'왼쪽 ':k?'오른쪽 ':'')+labels[name]})))
// Show precisely the source UV region used on the front of the assembled mesh.
export function showCrops(box,parts,issues,select){
 box.replaceChildren()
 const hint=document.createElement('p')
 hint.textContent='사진이 잘못 잘렸다면 부품을 눌러 외곽선을 지정해 줘. 미검출 부품은 비워 둬. 부품을 눌러 사진 위에 윤곽을 그려 줘.'
 box.append(hint)
 for(const {name,k,key,label} of sockets){
  const part=parts.find(a=>a.name===name&&(!a.k||a.k===k))
  const skin=part?.shape.skin
  const b=document.createElement('button')
  b.type='button';b.dataset.crop=key
  b.onclick=()=>select(key)
  if(skin){
   const {W,H,rgba}=skin,c=document.createElement('canvas')
   c.width=W;c.height=H
   const g=c.getContext('2d'),pixels=new Uint8ClampedArray(rgba)
   const path=part.shape.paths?.[0]
   if(path?.length){
    g.beginPath()
    for(const loop of part.shape.paths){
     loop.forEach(([u,v],i)=>g[i?'lineTo':'moveTo']((skin.flip?1000-u:u)*W/1000,v*H/1000))
     g.closePath()
    }
    g.putImageData(new ImageData(pixels,W,H),0,0)
    g.globalCompositeOperation='destination-in';g.fill('evenodd')
   }else g.putImageData(new ImageData(pixels,W,H),0,0)
   b.append(c)
  }
  const title=document.createElement('span')
  title.textContent=label
  b.append(title)
  if(part?.shape.paths?.length>1){
   const groups=shells(part.shape.paths),holes=groups.reduce((n,g)=>n+g.holes.length,0)
   const detail=document.createElement('small')
   detail.textContent=[groups.length>1&&('조각 '+groups.length),holes&&('구멍 '+holes)].filter(Boolean).join(' · ')
   b.append(detail)
  }
  if(!skin||issues.some(o=>!o.i&&o.name===name&&(!o.k||o.k===k))){
   const warn=document.createElement('strong')
   warn.textContent=skin?'보완됨':'미검출'
   b.append(warn)
  }
  box.append(b)
 }
 box.hidden=false
}
