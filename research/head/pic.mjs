import fs from 'fs'
export const dir=new URL('../small/',import.meta.url)
export function rgb(i){const b=fs.readFileSync(new URL(i+'.bmp',dir)),off=b.readUInt32LE(10),w=b.readInt32LE(18),h=b.readInt32LE(22),st=(w*3+3)&~3,d=new Uint8Array(w*h*3),H=Math.abs(h);for(let y=0;y<H;y++){const s=off+(h>0?H-1-y:y)*st;for(let x=0;x<w;x++){d[3*(y*w+x)]=b[s+3*x+2];d[3*(y*w+x)+1]=b[s+3*x+1];d[3*(y*w+x)+2]=b[s+3*x]}}return {d,w,h:H}}
export function gray(i){const {d,w,h}=rgb(i),g=new Float32Array(w*h);for(let k=0;k<w*h;k++)g[k]=.3*d[3*k]+.59*d[3*k+1]+.11*d[3*k+2];return {g,w,h}}
