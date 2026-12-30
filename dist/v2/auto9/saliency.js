export async function cut(images,ort,weights,progress){
 const side=320,n=side*side,session=await ort.InferenceSession.create(weights,{executionProviders:['wasm']})
 const maps=[]
 try {
  for(const {width,height,rgba} of images) {
    const source=new OffscreenCanvas(width,height),ctx=source.getContext('2d')
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer,rgba.byteOffset,rgba.length),width,height),0,0)
    const tmp=new OffscreenCanvas(side,side),sc=tmp.getContext('2d')
    sc.imageSmoothingQuality='high';sc.drawImage(source,0,0,side,side)
    const tensor=sc.getImageData(0,0,side,side),pixels=tensor.data
    const plane=new Float32Array(3*n)
    for(let k=0;k<3;k++) {
      const mean=[.485,.456,.406][k],dev=[.229,.224,.225][k]
      for(let i=0;i<n;i++)plane[i+k*n]=(pixels[i*4+k]/255-mean)/dev
    }
    const result=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',plane,[1,3,side,side])})
    const a=result[session.outputNames[0]].data
    let lo=Infinity,hi=-Infinity
    for(const x of a){if(x<lo)lo=x;if(x>hi)hi=x}
    if(!(hi-lo>1e-5))throw Error('no foreground signal')
    for(let i=0;i<n;i++){pixels[4*i]=(a[i]-lo)*255/(hi-lo);pixels[i*4+3]=255}
    sc.putImageData(tensor,0,0)
    ctx.drawImage(tmp,0,0,width,height)
    const m=ctx.getImageData(0,0,width,height).data
    const out=new Uint8Array(width*height)
    for(let i=0;i<out.length;i++)out[i]=m[i*4]
    maps.push(out)
    progress?.(maps.length/images.length)
  }
 } finally {await session.release()}
 return maps
}
