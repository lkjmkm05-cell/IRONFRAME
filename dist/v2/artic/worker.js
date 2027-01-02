import {walkable} from './stride.js'
import {fit} from './fit.js'
import {doubts} from './doubt.js'
import {faces} from './faces.js'
import {bake} from './bake.js'
import {openPhoto,fromAtlas} from './photos.js'
import {edgeStats} from './seams.js'

const trunk=new Set(['head','chest','pack','root'])

// Accept either the auto9 worker's full result or a previously baked,
// gzipped triangle stream. Even cached geometry is fitted from scratch.
// backs는 자리를 찾은 머리 뒤쪽 사진이다. 머리와 등의 색에만 보탠다.
onmessage=async ({data:{mesh,arrays,atlas,summary,photos,face,backs=[]}})=>{
  try{
    let packed,texture,metrics,angles,details,fitted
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
      for(const back of backs)views.push({...back,extra:true,photo:await openPhoto(back.file,back)})
      // 색을 입혀도 모양은 그대로라서 관절을 먼저 나눠 머리 면을 알려 준다.
      fitted=fit(packed,summary.head,summary.arms,summary.rig)
      const head=fitted.labels.map(l=>fitted.rig.keys[l]==='head'?1:0),own=fitted.labels.map(l=>trunk.has(fitted.rig.keys[l])?1:0)
      const after=bake(packed,views,{angles:true,head,own})
      metrics={seams:edgeStats(before,after),stats:after.stats}
      packed=after.packed
      const canvas=new OffscreenCanvas(after.width,after.height)
      canvas.getContext('2d').putImageData(new ImageData(after.data,after.width),0,0)
      texture=await canvas.convertToBlob({type:'image/jpeg',quality:.95})
      details={views:after.cams.map((c,i)=>({...c,slot:scores[i].slot??i+1})),board:after.board,files:images.map(v=>v.file),close:face}
      const {data,width,height,...rest}=after.angles
      const board=new OffscreenCanvas(width,height)
      board.getContext('2d').putImageData(new ImageData(data,width),0,0)
      angles={...rest,image:await board.convertToBlob({type:'image/jpeg',quality:.92})}
    }
    const {rig,labels}=fitted??fit(packed)
    Object.assign(rig,walkable(rig))
    // 얼굴을 더 또렷하게 하지 못해도 로봇은 그대로 만든다.
    let match=null
    if(details)try{
      const made=await faces({packed,labels,rig,...details})
      match=made?.match??null
      if(made?.tiles.length){
        const {data,width,height,tiles}=made,board=new OffscreenCanvas(width,height)
        board.getContext('2d').putImageData(new ImageData(data,width),0,0)
        angles.face={tiles,image:await board.convertToBlob({type:'image/jpeg',quality:.92})}
      }
    }catch{match=face?0:null}
    postMessage({packed,texture,metrics,rig,labels,angles,face:match,doubts:doubts(packed,rig)},[packed.buffer,labels.buffer])
  }catch(error){postMessage({error:error.message})}
}
