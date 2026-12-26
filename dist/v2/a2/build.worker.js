import * as T from '../../t.js'
import {grid, cameraAt} from '../validation/cameras.js'
import {compareMasks} from '../validation/metrics.js'
import {carve} from '../reconstruction/visual-hull.js'
import {surfaceNets} from '../reconstruction/surface-nets.js'
import {sharpen} from '../reconstruction/sharpen.js'
import {simplify} from '../reconstruction/simplify.js'
import {studio, finish} from './studio.js'
import {paint} from './paint.js'
import {budget, extended, holdouts, groups} from './protocol.js'

const step = 2 * grid.extent / (grid.size - 1)
const status = (label,percent) => postMessage({stage:'progress',label,percent})

function refine(raw) {
  const mesh = simplify(sharpen(raw,step),49500)
  if (!mesh.indices.length || mesh.indices.length/3>budget) throw Error('삼각형 예산을 충족하지 못했습니다.')
  return mesh
}

async function reconstruct(views) {
  const models = []
  for (const {key,count,label} of groups) {
    const photos=views.slice(0,count)
    const start = count===9 ? 4 : 18
    const field=carve(photos,{...grid,progress:t=>status(label+' · 실루엣 교차',start+9*t)})
    const raw=surfaceNets(field,grid)
    status(label+' · 모서리 보정과 경량화',start+10)
    const corrected=refine(raw)
    models.push({name:key, mesh:corrected, photos, creased:true},
      {name:key+'Raw',mesh:raw,photos,creased:false})
    if (count===17) {
      status('가슴 장갑 마스크와 템플릿 맞춤',33)
      const {fitIntake} = await import('./template.js')
      const fitted = fitIntake(field,grid,photos)
      models.push({name:'part',mesh:refine(surfaceNets(fitted.field,grid)), photos, creased:true, depth:fitted.depth})
    }
  }
  return models
}

async function run() {
  const {photograph,render,encode,dispose,robot} = studio()
  try {
    status('사진 17장 생성',1)
    const views=extended.map(photograph)
    const models=await reconstruct(views)
    // The holdout set is used only once all shapes have been fixed.
    const masks=[]
    for (const [i,pose] of holdouts.entries()) {
      const camera=cameraAt(pose)
      const {mask,rgba}=render(robot,camera)
      masks.push(mask)
      const images=[await encode(rgba),await encode(render(robot,camera,true).rgba)]
      postMessage({stage:'frame',name:'source',i,images})
    }
    for (const [j,{name,mesh,creased,photos,depth}] of models.entries()) {
      const start=38+60*j/models.length
      status(photos.length+'장 · 사진 색상 투영',start)
      const {geometry, texture, unknown}=paint(mesh,photos,step,creased)
      const model=new T.Mesh(geometry,new T.MeshStandardMaterial({...finish,map:texture}))
      postMessage({stage:'model',name,triangles:mesh.indices.length/3,unknown,depth})
      for (const [i,pose] of holdouts.entries()) {
        const camera=cameraAt(pose)
        const {mask,rgba}=render(model,camera)
        const {diff,...metrics}=compareMasks(masks[i],mask)
        const images=[await encode(rgba),await encode(render(model,camera,true).rgba),await encode(diff)]
        postMessage({stage:'frame',name,i,images,metrics})
        status('시점별 비교 렌더링 · '+(j+1)+' / '+models.length,start+60*(i+1)/holdouts.length/models.length)
      }
      texture.dispose()
      model.material.dispose()
      geometry.dispose()
    }
    postMessage({stage:'done'})
  } finally {
    dispose()
  }
}
self.onmessage=()=>run().catch(error=>{
  postMessage({stage:'error',message:error.message})
  console.error(error)
})
