import * as T from '../../t.js'

// One depth-tested ID pass per stroke, at display resolution. Sampling the
// rendered IDs also rejects *front-facing* triangles hidden by other parts.
export function surfaceBrush(renderer,geometry){
  const n=geometry.attributes.position.count
  const ids=new Uint8Array(n*3)
  for(let j=0;j<n;j++){
    const id=Math.floor(j/3)+1
    ids[3*j]=id&255;ids[3*j+1]=(id>>8)&255;ids[3*j+2]=id>>16
  }
  const model=new T.BufferGeometry()
  model.setAttribute('position',geometry.attributes.position)
  model.setAttribute('color',new T.BufferAttribute(ids,3,true))
  const scene=new T.Scene()
  scene.add(new T.Mesh(model,new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,toneMapped:false,blending:T.NoBlending
  })))
  const target=new T.WebGLRenderTarget(1,1,{samples:0})
  let pixels,width,height
  function sample(camera,w,h){
    width=w;height=h
    target.setSize(w,h)
    if(!pixels||pixels.length!==4*w*h)pixels=new Uint8Array(4*w*h)
    const prior=renderer.getRenderTarget()
    try{
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      renderer.readRenderTargetPixels(target,0,0,w,h,pixels)
    }finally{renderer.setRenderTarget(prior)}
  }
  function face(x,y){
    const i=4*((height-1-Math.floor(y))*width+Math.floor(x))
    if(x<0||y<0||x>=width||y>=height)return -1
    return (pixels[i]+(pixels[i+1]<<8)+(pixels[i+2]<<16))-1
  }
  function stamp(x,y,r,fn){
    for(let j=Math.floor(y-r);j<=y+r;j++){
      for(let i=Math.floor(x-r);i<=x+r;i++){
        if((i-x)**2+(j-y)**2>r*r)continue
        const k=face(i,j)
        if(k>=0&&k<n/3)fn(k)
      }
    }
  }
  return {sample,face,stamp}
}
