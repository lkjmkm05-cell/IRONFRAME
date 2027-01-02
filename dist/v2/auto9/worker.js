// The test host supplies same-origin, license-checked ONNX runtime files.
// No remote service receives images. Import only the local runtime.
import {restoreNine} from './recover.js'
onmessage=async ({data:{files,skip,head}})=>{
  try{
    const start=performance.now()
    const progress=(stage,fraction)=>postMessage({stage,fraction})
    const {geometry,texture,views,reports,summary}=await restoreNine(files,{progress,skip,head})
    const arrays=['position','normal','uv'].map(key=>geometry.attributes[key].array)
    const {data,width,height}=texture.image
    const images=views.map(({slot,rgba,width,height,mask},i)=>({slot,rgba,width,height,mask,projection:reports[i].mask}))
    summary.elapsed=performance.now()-start
    postMessage({summary,arrays,atlas:{width,height,data},images},[
      ...arrays.map(a=>a.buffer),data.buffer,
      ...images.flatMap(i=>[i.rgba.buffer,i.mask.buffer,i.projection.buffer])
    ])
  }catch(e){
    const images=e.views?.map(({slot,rgba,width,height,mask})=>({slot,rgba,width,height,mask}))
    postMessage({error:e.message,images,issues:e.issues,numbers:e.numbers})
  }
}
