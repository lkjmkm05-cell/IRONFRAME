import {ShaderChunk} from './t.js'
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
const turn=2*Math.PI

// Only blend neighbouring cameras. On an uncovered arc fade to the
// permanently mapped surface, never interpolate across opposite faces.
export function chooseViews(cameras,angle,out){
 const a=((angle%turn)+turn)%turn
 let left,right,dl=turn,dr=turn
 for(const cam of cameras){
  const d=(a-cam.i*Math.PI/4+turn)%turn
  if(d<dl){dl=d;left=cam}
  if(turn-d<dr){dr=turn-d;right=cam}
 }
 if(dl+dr<=Math.PI/2+1e-7){
  const width=Math.min(.46,Math.PI/10/(dl+dr))
  out.a=left;out.b=right;out.mix=smooth(((dl/(dl+dr)-.5)/width+1)/2)
 }else{
  out.a=dl<dr?left:right;out.b=null
  out.mix=smooth((Math.min(dl,dr)-Math.PI/8)/(Math.PI/8))
 }
 if(out.mix===1){out.a=out.b;out.mix=0}
 if(!out.mix)out.b=null
 return out
}

// Reuse the existing atlas. Never interpolate UV values across unrelated
// atlas rectangles. Mix sampled colours in the renderer's linear space.
export function enableBlend(mesh){
 const amount={value:0},fallback={value:0},mat=mesh.material
 mesh.viewBlend=amount;mesh.viewFallback=fallback
 mat.customProgramCacheKey=()=> 'ironframe-photo-pair-v2'
 mat.onBeforeCompile=shader=>{
  shader.uniforms.viewMix=amount;shader.uniforms.viewFallback=fallback
  shader.vertexShader='attribute vec2 alternateUv;\nattribute vec2 fallbackUv;\nvarying vec2 otherView;\nvarying vec2 baseView;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\notherView=alternateUv;\nbaseView=fallbackUv;')
  const sample=ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;',`
   if(viewMix>0.0)sampledDiffuseColor=mix(sampledDiffuseColor,texture2D(map,otherView),viewMix);
   if(viewFallback>0.0)sampledDiffuseColor=mix(sampledDiffuseColor,texture2D(map,baseView),viewFallback);
   diffuseColor *= sampledDiffuseColor;`)
  shader.fragmentShader='uniform float viewMix;\nuniform float viewFallback;\nvarying vec2 otherView;\nvarying vec2 baseView;\n'+shader.fragmentShader.replace('#include <map_fragment>',sample)
 }
}

// Intersect triangles at 25 shared heights, then align each projected
// span to the photograph's visible row. Missing rows keep affine mapping.
export function registerPaint(p,start,skin,cam){
 const {c,s,top,bottom,l,r,flip}=cam,rows=skin.rows
 if(!rows?.length||cam.i===0||cam.i===4)return
 const bounds=Array.from({length:25},()=>[Infinity,-Infinity])
 for(let j=start;j<p.count;j+=3)for(let a=j;a<j+3;a++){
  const b=a===j+2?j:a+1
  const y=(top-p.getY(a))*24/(top-bottom),z=(top-p.getY(b))*24/(top-bottom)
  if(Math.abs(z-y)<1e-6)continue
  const x=p.getX(a)*c+p.getZ(a)*s,dx=p.getX(b)*c+p.getZ(b)*s-x
  for(let n=Math.max(0,Math.ceil(Math.min(y,z)-1e-6));n<=Math.min(24,Math.max(y,z)+1e-6);n++){
   const u=(x+dx*clamp((n-y)/(z-y))-l)/(r-l)
   bounds[n][0]=Math.min(bounds[n][0],u);bounds[n][1]=Math.max(bounds[n][1],u)
  }
 }
 const first=rows.findIndex(Boolean),last=rows.findLastIndex(Boolean)
 if(last-first<4)return
 cam.y0=first/(rows.length-1);cam.ys=(last-first)/(rows.length-1)
 cam.bands=bounds.map(([a,b],n)=>{
  const row=rows[Math.round(first+(last-first)*n/24)]
  if(!row||b-a<.12||row[1]-row[0]<.12)return [1,0]
  const lo=flip?1-row[1]:row[0],hi=flip?1-row[0]:row[1]
  const scale=Math.max(.58,Math.min(1.55,(hi-lo)/(b-a)))
  const center=(a+b)/2
  const shift=Math.max(-.21,Math.min(.21,(lo+hi)/2-center))
  return [scale,shift+center*(1-scale)]
 })
}
export function projectCamera(tex,p,start,cam){
 const {c,s,l,r,top,bottom,u,v,du,dv,bands,y0=0,ys=1}=cam
 for(let j=start;j<p.count;j++){
  let x=(p.getX(j)*c+p.getZ(j)*s-l)/(r-l)
  const y=clamp((top-p.getY(j))/(top-bottom))
  if(bands){
   const t=y*24,i=Math.min(23,Math.floor(t)),a=bands[i],b=bands[i+1]
   x=(a[0]*x+a[1])*(i+1-t)+(b[0]*x+b[1])*(t-i)
  }
  tex.setXY(j,u+du*clamp(x),v+dv*(y0+y*ys))
 }
 tex.needsUpdate=true
}
