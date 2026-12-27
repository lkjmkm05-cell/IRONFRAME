import { calibrate } from './calibrate.js'
import { colorCut } from './mask.js'

export const slots=Array.from({length:17},(_,i)=>{
  const top=i===8, high=i>8
  const yaw=top?null:(high?i-9:i)*45
  const no=String(i+1).padStart(2,'0')
  return {no,yaw,top,high,label:no+' · '+(top?'수직 윗면':(high?'위 대각선 ':'낮은 각도 ')+yaw+'°')}
})

export function orientation(index, camera) {
  const {yaw,high,top}=slots[index]
  const a=camera.elevation
  if (top) return a<75?'기체 바로 위에서 매트와 평행하게 촬영하세요.':''
  const delta=Math.abs((camera.yaw-yaw+540)%360-180)
  if (delta>20) return '방향이 다릅니다. 매트의 '+yaw+'° 위치인지, 파일 순서가 맞는지 확인하세요.'
  if (high ? a<33 || a>64 : a<8 || a>=33) return (high?'위 대각선 약 45°':'매트 기준 약 20°')+'에서 다시 촬영하세요.'
  return ''
}

// A camera fit for the first nine must never use the additional eight views.
export function align(photos,count) {
  if ((count!==9 && count!==17) || photos.length<count) throw new Error('정렬 · 9장 또는 17장이 필요합니다.')
  // A bad first photo must not make us flag the second one for a retake.
  const shape=p=>p && p.width+'x'+p.height
  const frequency=new Map()
  for (const p of photos.slice(0,count)) {
    if (p) frequency.set(shape(p),(frequency.get(shape(p))||0)+1)
  }
  const common=[...frequency].sort((a,b)=>b[1]-a[1])[0]?.[0]
  const views=Array.from({length:count},(_,i)=>{
    const image=photos[i]
    if (!image || shape(image)!==common)
      throw Object.assign(new Error(slots[i].label+' · 같은 화면 비율과 방향의 원본 사진을 넣으세요.'),{index:i})
    return image
  })
  const {cameras}=calibrate(views)
  cameras.forEach((c,i)=>{
    const issue=orientation(i,c)
    if (issue) throw Object.assign(new Error(slots[i].label+' · '+issue),{index:i})
  })
  return cameras
}

// Remove only decoded, visible squares. Extrapolating the whole mat here
// would erase the feet and any armor occluding its far side.
export function cut(image,threshold) {
  const mask=colorCut(image,threshold)
  const {width,height}=image
  for (const {corners:q} of image.tags) {
    const xs=q.map(p=>p.x), ys=q.map(p=>p.y)
    const x0=Math.max(0,Math.floor(Math.min(...xs))-1), x1=Math.min(width,Math.ceil(Math.max(...xs))+1)
    const y0=Math.max(0,Math.floor(Math.min(...ys))-1), y1=Math.min(height,Math.ceil(Math.max(...ys))+1)
    const edges=q.map(({x,y},i)=>{
      const dx=q[(i+1)%4].x-x, dy=q[(i+1)%4].y-y
      return {x,y,dx,dy,pad:Math.hypot(dx,dy)}
    })
    for (let y=y0;y<y1;y++) for (let x=x0;x<x1;x++) {
      if (edges.every(e=>e.dx*(y+.5-e.y)-e.dy*(x+.5-e.x)>=-e.pad)) mask[y*width+x]=0
    }
  }
  return mask
}

export function overlap(mask,rgba) {
  let inter=0, union=0
  for (let i=0;i<mask.length;i++) {
    const render=rgba[4*i+3]>127
    if (render && mask[i]) inter++
    if (render || mask[i]) union++
  }
  return union?inter/union:null
}
