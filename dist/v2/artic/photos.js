// 원본 사진에서 기체가 있는 부분만 색을 입힐 해상도로 읽는다.
// 윤곽 계산에 쓴 사진은 긴 변 1,024픽셀이고, 색은 그 두 배까지 쓴다.
const detail=2,margin=4

export function bounds(mask,w,h){
  let x0=w,y0=h,x1=-1,y1=-1
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++)if(mask[i]){
    if(x<x0)x0=x
    if(x>x1)x1=x
    if(y<y0)y0=y
    y1=y
  }
  return x1<0?{x0:0,y0:0,x1:Math.min(w,2),y1:Math.min(h,2)}:
    {x0:Math.max(0,x0-margin),y0:Math.max(0,y0-margin),x1:Math.min(w,x1+margin+1),y1:Math.min(h,y1+margin+1)}
}

export async function openPhoto(file,{mask,width,height}){
  const source=await createImageBitmap(file)
  try{
    const {x0,y0,x1,y1}=bounds(mask,width,height),ratio=source.width/width,scale=Math.min(detail,Math.max(1,ratio))
    const w=Math.round((x1-x0)*scale),h=Math.round((y1-y0)*scale)
    const context=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true})
    context.imageSmoothingQuality='high'
    context.drawImage(source,x0*ratio,y0*source.height/height,(x1-x0)*ratio,(y1-y0)*source.height/height,0,0,w,h)
    return {data:context.getImageData(0,0,w,h).data,width:w,height:h,x:x0*scale,y:y0*scale,scale}
  }finally{source.close()}
}

// 원본 사진이 없으면 복원 결과의 사진 모음에서 읽는다.
export function fromAtlas({data,width,height},count){
  const cols=Math.ceil(Math.sqrt(count)),w=width/cols,h=height/Math.ceil(count/cols)
  if(!Number.isInteger(w)||!Number.isInteger(h)||data.length!==4*width*height)throw Error('사진 배열의 크기를 확인하세요.')
  return Array.from({length:count},(_,i)=>{
    const cell=new Uint8ClampedArray(4*w*h),mask=new Uint8Array(w*h),x=i%cols*w,y=Math.floor(i/cols)*h
    for(let j=0;j<h;j++)cell.set(data.subarray(4*((y+j)*width+x),4*((y+j)*width+x+w)),4*j*w)
    for(let j=i?0:1;j<mask.length;j++)mask[j]=cell[4*j+3]?1:0
    return {width:w,height:h,mask,photo:{data:cell,width:w,height:h,x:0,y:0,scale:1}}
  })
}
