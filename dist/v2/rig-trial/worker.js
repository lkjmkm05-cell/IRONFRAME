import {partition} from './partition.js'
import {inspect} from './analyze.js'

// When loading a private trial in the repository viewer, derive measurements
// from the actual face assignments and motion code on this branch.
self.onmessage=async ({data:{mesh,map,rig}})=>{
  try{
    const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
    const stream=new Blob([bytes(mesh)]).stream().pipeThrough(new DecompressionStream('gzip'))
    const raw=await new Response(stream).arrayBuffer()
    const parts=partition(new Float32Array(raw),bytes(map),rig.keys)
    self.postMessage({analysis:inspect(parts,rig)})
  }catch(e){self.postMessage({error:e.message})}
}
