import {inspectFile} from './quality.js'

// 디코딩 중 새 파일을 받아도 동시에 큰 비트맵을 여러 개 만들지 않는다.
let queue=Promise.resolve()
onmessage=({data:{file,id}})=>{
  queue=queue.then(async()=>{
    try{postMessage({id,info:await inspectFile(file)})}
    catch{postMessage({id,info:{error:true}})}
  })
}
