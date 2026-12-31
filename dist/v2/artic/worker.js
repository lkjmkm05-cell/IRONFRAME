import {safeStride} from './stride.js'
import {fit} from './fit.js'
import {bake} from './bake.js'
import {openPhoto,fromAtlas} from './photos.js'
import {edgeStats} from './seams.js'

// Accept either the auto9 worker's full result or a previously baked,
// gzipped triangle stream. Even cached geometry is fitted from scratch.
onmessage=async ({data:{mesh,arrays,atlas,summary,photos}})=>{
  try{
    let packed,texture,metrics
    if(mesh){
      const stream=mesh.stream().pipeThrough(new DecompressionStream('gzip'))
      packed=new Float32Array(await new Response(stream).arrayBuffer())
    }else{
      packed=new Float32Array(arrays.reduce((n,a)=>n+a.length,0))
      let base=0
      for(const a of arrays){packed.set(a,base);base+=a.length}
      const before={packed,...atlas}
      const {scores}=summary,images=photos??fromAtlas(atlas,scores.length)
      const views=[]
      for(const [i,image] of images.entries())
        views.push({...scores[i],...image,front:(scores[i].slot??i+1)===1,photo:image.photo??await openPhoto(image.file,image)})
      const after=bake(packed,views)
      metrics={seams:edgeStats(before,after),stats:after.stats}
      packed=after.packed
      const canvas=new OffscreenCanvas(after.width,after.height)
      canvas.getContext('2d').putImageData(new ImageData(after.data,after.width),0,0)
      texture=await canvas.convertToBlob({type:'image/jpeg',quality:.95})
    }
    const {rig,labels}=fit(packed)
    rig.stride=safeStride(rig)
    postMessage({packed,texture,metrics,rig,labels},[packed.buffer,labels.buffer])
  }catch(error){postMessage({error:error.message})}
}
