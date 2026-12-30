import {fitPhotos} from './photos.js'

onmessage=async ({data})=>{
  const progress=(stage,fraction)=>postMessage({stage,fraction})
  const result=await fitPhotos(data,progress)
  postMessage({result})
}
