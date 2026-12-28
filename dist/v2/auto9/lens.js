// EXIF FocalLengthIn35mmFilm uses the diagonal of a 36 × 24 mm frame.
// Only orientation-corrected raster dimensions and this lens tag are needed.
export function focal35(bytes){
  try{
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    if(v.getUint16(0)!==0xffd8)return null
    for(let p=2;p+10<v.byteLength;){
      const id=v.getUint16(p),size=v.getUint16(p+2)
      if(id===0xffda||size<2)break
      if(id===0xffe1&&v.getUint32(p+4)===0x45786966){
        const base=p+10,little=v.getUint16(base)===0x4949
        const u16=i=>v.getUint16(base+i,little),u32=i=>v.getUint32(base+i,little)
        function tag(dir,id){
          const n=u16(dir)
          for(let j=0;j<n;j++){
            const q=dir+2+j*12
            if(u16(q)===id&&u32(q+4)===1)return u16(q+2)===3?u16(q+8):u32(q+8)
          }
        }
        const sub=tag(u32(4),0x8769),f=sub&&tag(sub,0xa405)
        return f>=10&&f<=400?f:null
      }
      p+=2+size
    }
  }catch{ /* Truncated header. Fall back to an estimated focal length. */ }
  return null
}
export function lens(width,height,equivalent){
  return Math.hypot(width,height)/height*(equivalent||32)/Math.hypot(36,24)
}
