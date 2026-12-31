// AI를 기다리지 않고 중앙부의 밝기와 방향별 경계 선명도를 잰다.
// 1픽셀과 4픽셀 밝기 차의 에너지 비율로 배경 면적과 대비의 영향을 줄인다.
export function metrics(rgba,w,h){
  const gray=new Uint8Array(w*h)
  for(let i=0,j=0;i<gray.length;i++,j+=4)gray[i]=(77*rgba[j]+150*rgba[j+1]+29*rgba[j+2])>>8
  let light=0,count=0,x1=0,x4=0,y1=0,y4=0
  const left=Math.max(4,Math.floor(.17*w)),top=Math.max(4,Math.floor(.17*h))
  for(let y=top;y<h-top;y++)for(let x=left;x<w-left;x++){
    const i=y*w+x,v=gray[i]
    light+=v;count++
    x1+=(v-gray[i-1])**2;x4+=(v-gray[i-4])**2
    y1+=(v-gray[i-w])**2;y4+=(v-gray[i-4*w])**2
  }
  return {light:light/count,x:x1/(x4||1),y:y1/(y4||1),contrast:(x4+y4)/count}
}

function resize(src){
  const scale=1024/Math.max(src.width,src.height)
  const width=Math.round(src.width*scale),height=Math.round(src.height*scale)
  if(Math.min(width,height)<10)throw Error('사진의 가로와 세로를 확인하세요.')
  const canvas=new OffscreenCanvas(width,height),ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(src,0,0,width,height)
  return ctx
}

// 일반 HTTP에서 Web Crypto를 지원하지 않아도 전체 화소를 비교용 값에 반영한다.
async function fingerprint(data){
  if(crypto.subtle)return new Uint8Array(await crypto.subtle.digest('SHA-256',data)).join('.')
  let a=0,b=0
  for(const byte of data){
    a=Math.imul(a^byte,16777619)
    b=(Math.imul(b,31)+byte)|0
  }
  return a+'.'+b
}

export async function inspectFile(file){
  const src=await createImageBitmap(file)
  let ctx
  try{ctx=resize(src)}finally{src.close()}
  const {width,height}=ctx.canvas
  const data=ctx.getImageData(0,0,width,height).data
  const thumb=new OffscreenCanvas(Math.round(width/4),Math.round(height/4))
  thumb.getContext('2d').drawImage(ctx.canvas,0,0,thumb.width,thumb.height)
  return {width,height,...metrics(data,width,height),hash:await fingerprint(data),
    preview:await thumb.convertToBlob({type:'image/jpeg',quality:.85})}
}
