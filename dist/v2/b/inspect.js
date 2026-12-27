import { cleanMat } from './cleanup.js'
import { detect } from './markers.js'
import { diagnose, removeInkDust } from './mask.js'
import { calibrate } from './calibrate.js'
import { orientation, cut } from './session.js'

function pixels(bitmap,longEdge) {
  const k=longEdge/Math.max(bitmap.width,bitmap.height)
  const width=Math.round(bitmap.width*k), height=Math.round(bitmap.height*k)
  const canvas=new OffscreenCanvas(width,height), ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(bitmap,0,0,width,height)
  const rgba=ctx.getImageData(0,0,width,height).data
  canvas.width=canvas.height=1
  return {width,height,rgba}
}

export function preflight(image,index) {
  if (image.tags.length<3) return {error:'판독 마커가 부족합니다. 매트의 두 변에 걸쳐 선명한 마커를 3개 이상 담으세요.'}
  try {
    const camera=calibrate([image]).cameras[0]
    return {camera,issue:orientation(index,camera)}
  } catch (e) {
    // A single perpendicular view has no focal-length information.
    if (index===8 && e.message.includes('초점거리')) return {issue:'수직 사진은 다른 사진과 함께 보정합니다.'}
    return {error:e.message.replace(/^1번 사진 · /,'')}
  }
}

export async function inspect(file,index) {
  let bmp
  try {
    bmp=await createImageBitmap(file,{imageOrientation:'from-image'})
  } catch {
    throw new Error('사진을 열지 못했습니다. 원본 JPEG, PNG 또는 WebP 파일을 사용하세요.')
  }
  try {
    const length=Math.max(bmp.width,bmp.height)
    if (Math.min(bmp.width,bmp.height)<320) throw new Error('해상도가 부족합니다. 축소 전 원본을 넣으세요.')
    const input=pixels(bmp,Math.min(length,1600))
    const {tags,points}=detect(input)
    const photo=pixels(bmp,800)
    const sx=photo.width/input.width, sy=photo.height/input.height
    photo.points=points.map(p=>({...p,u:p.u*sx,v:p.v*sy}))
    photo.tags=tags.map(({id,corners})=>({id,corners:corners.map(p=>({x:p.x*sx,y:p.y*sy}))}))
    photo.alignment=preflight(photo,index)
    photo.threshold=43
    photo.mask=cut(photo,photo.threshold)
    // Match partially visible ink at detection resolution. Ignore the extra
    // eight cameras here, so adding images never changes a shared mask.
    const pose=photo.alignment.camera
    if (pose && !photo.alignment.issue && !pose.warnings.length) {
      const full={...input,tags}
      full.mask=cut(full,photo.threshold)
      const clean=cleanMat(full,pose)
      const before=photo.mask.slice()
      for (let y=0;y<photo.height;y++) for (let x=0;x<photo.width;x++) {
        const j=y*photo.width+x
        if (!photo.mask[j]) continue
        const k=Math.floor((y+.5)/sy)*input.width+Math.floor((x+.5)/sx)
        if (full.mask[k] && !clean[k]) photo.mask[j]=0
      }
      removeInkDust(photo.mask,photo.width,before)
    }
    photo.check=diagnose(photo)
    return photo
  } finally { bmp.close() }
}
