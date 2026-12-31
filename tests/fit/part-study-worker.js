import {fitPhotos} from '../../dist/v2/fit/photos.js'
import {findShapes} from '../../dist/v2/fit/part-shapes.js'
import {findWeapon} from './weapon-study.js'

onmessage=async ({data})=>{
  const progress=(stage,fraction)=>postMessage({stage,fraction})
  let weaponMs
  const result=await fitPhotos(data,progress,(projection,values)=>{
    const shapes=findShapes(projection,values,progress,true)
    const start=performance.now()
    const weapon=findWeapon(projection,values)
    weaponMs=performance.now()-start
    return {...shapes,weapon}
  })
  postMessage({result,weaponMs})
}
