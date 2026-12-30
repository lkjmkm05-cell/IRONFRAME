// The test host supplies same-origin, license-checked ONNX runtime files.
// No remote service receives images. Import only the local runtime.
import {restoreNine} from './recover.js'
onmessage=async ({data:{files,weights}})=>{
  try{
    const start=performance.now()
    let ort
    if(weights){
      try{
        ort=await import('./vendor/ort.wasm.min.mjs')
        ort.env.wasm.numThreads=1
        ort.env.wasm.wasmPaths=new URL('./vendor/',location.href).href
        weights=new Uint8Array(await weights.arrayBuffer())
      }catch{ort=null}
    }
    const progress=(stage,fraction)=>postMessage({stage,fraction})
    const {geometry,texture,views,reports,summary}=await restoreNine(files,{ort,weights,progress})
    const arrays=['position','normal','uv'].map(key=>geometry.attributes[key].array)
    const {data,width,height}=texture.image
    const images=views.map(({rgba,width,height,mask},i)=>({rgba,width,height,mask,projection:reports[i].mask}))
    summary.elapsed=performance.now()-start
    postMessage({summary,arrays,atlas:{width,height,data},images},[
      ...arrays.map(a=>a.buffer),data.buffer,
      ...images.flatMap(i=>[i.rgba.buffer,i.mask.buffer,i.projection.buffer])
    ])
  }catch(e){
    const images=e.views?.map(({rgba,width,height,mask})=>({rgba,width,height,mask}))
    postMessage({error:e.message,images})
  }
}
