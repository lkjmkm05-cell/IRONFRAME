import {carve} from '../reconstruction/visual-hull.js'
import {frame,slots} from './frame.js'
import {loft,panel} from './shells.js'
import {texture} from './texture.js'

// A mask intersection is used as a 3D measuring grid only. No global mesh
// is generated. Each pre-attached rigid part queries this grid separately.
export function measure(views,rig,size=244){
  if(views?.length!==9)throw Error('정면부터 8방향과 윗면을 순서대로 제공하세요.')
  if(!Number.isInteger(size)||size<32||size>320)throw Error('측정 격자 해상도를 확인하세요.')
  const extent=.68,step=2*extent/(size-1)
  const field=carve(views,{size,extent})
  const grid=Array.from({length:size},(_,j)=>({y:extent-j*step,points:[]}))
  for(let z=0;z<size;z++)for(let j=0;j<size;j++){
    const start=(size*z+size-1-j)*size
    for(let i=0;i<size;i++){
      if(field[start+i]<=0)continue
      if(!i||!j||!z||i===size-1||j===size-1||z===size-1)
        throw Error('기체가 측정 범위를 벗어납니다. 카메라 정렬을 확인하세요.')
      grid[j].points.push([step*i-extent,step*z-extent])
    }
  }
  return {grid,step}
}

export function fitSlots(rig,{grid,step}){
  const pieces=[],missing=[]
  for(const slot of slots(rig,step)){
    const {top,bottom,within,id}=slot
    const rows=grid.filter(({y})=>y<=top&&y>=bottom).map(({y,points})=>({
      y,points:points.filter(([x,z])=>within(x,y,z))
    }))
    while(rows.length&&!rows[0].points.length)rows.shift()
    while(rows.length&&!rows.at(-1).points.length)rows.pop()
    if(rows.length<3||rows.reduce((n,r)=>n+r.points.length,0)<20){
      missing.push(id)
      continue
    }
    // Short internal holes may be measured from their immediate neighbours.
    // Do not bridge a completely unsupported interval with a stock limb.
    let gap=0
    for(const row of rows){
      if(!row.points.length)gap++
      else gap=0
      if(gap>2)break
    }
    // Contour panels keep the main connected island via isolate(). A
    // disconnected speck can never invalidate a supported plate or add a
    // strip across air. Section lofts require contiguous measurements.
    if(gap>2&&!slot.plate){missing.push(id);continue}
    for(let j=1;j<rows.length-1;j++)if(!slot.plate&&!rows[j].points.length){
      rows[j].points=rows[j-1].points
      rows[j].interpolated=true
    }
    if(id.startsWith('foot'))rows.at(-1).y=bottom
    const piece=(slot.plate?panel:loft)(slot,rows,step)
    if(!piece?.position.length){missing.push(id);continue}
    pieces.push(piece)
  }
  if(!pieces.length)throw Error('사진 윤곽과 관절 위치가 맞지 않습니다. 누끼와 정렬을 확인하세요.')
  return {pieces,missing}
}

export function assemble(views,guides,{size,progress}={}){
  const rig=frame(guides)
  progress?.('다방향 측정')
  const samples=measure(views,rig,size)
  progress?.('독립 파츠 맞춤')
  const {pieces,missing}=fitSlots(rig,samples)
  const triangles=pieces.reduce((n,p)=>n+p.position.length/9,0)
  if(triangles>50000)throw Error('삼각형이 5만 개를 넘습니다. 측정 해상도를 낮춰 다시 시도하세요.')
  progress?.('사진 투영')
  const {coverage,...atlas}=texture(pieces,views)
  const areas=[0,0,0]
  for(const {area} of Object.values(coverage))area.forEach((a,i)=>areas[i]+=a)
  const total=areas.reduce((a,b)=>a+b,0)
  const rates=areas.map(a=>a/total)
  const notes=[]
  if(missing.length)notes.push('형상을 찾지 못해 생략한 파츠 · '+missing.join(', '))
  notes.push('전체 표면적 중 사진 직접 투영 '+(100*rates[0]).toFixed(1)+'% · 추정 '+(100*rates[1]).toFixed(1)+'% · 색 미확인 '+(100*rates[2]).toFixed(1)+'% (관절 안쪽 포함)')
  return {model:{rig,pieces,missing,coverage,rates,notes,triangles},atlas}
}
