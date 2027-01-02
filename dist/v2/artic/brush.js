import * as T from '../../t.js'

// 칠한 자국에 둘러싸인 작은 조각. 크기가 limit를 넘으면 일부러 남긴 부분으로 본다.
export function specks(near,done,seeds,limit=30){
  const extra=[],seen=new Set()
  for(const f of seeds)for(let k=0;k<3;k++){
    const e=near[3*f+k],start=e<0?-1:e/3|0
    if(start<0||seen.has(start)||done(start))continue
    const group=[start]
    seen.add(start)
    let open=false
    for(let q=0;q<group.length&&!open;q++)for(let j=0;j<3;j++){
      const n=near[3*group[q]+j],g=n<0?-1:n/3|0
      if(g<0||done(g)||group.includes(g))continue
      // 이미 큰 조각으로 밝혀진 곳에 닿으면 그 일부다.
      if(seen.has(g)||group.length>=limit){open=true;break}
      seen.add(g);group.push(g)
    }
    if(!open)extra.push(...group)
  }
  return extra
}

// 화면의 한 점보다 작은 삼각형은 ID 그림에 나타나지 않는다. 중심이 붓 안에 있고
// 그 자리의 맨 앞 표면과 깊이가 같으면 함께 칠한다.
export function centers(position,camera,w,h){
  const n=position.length/9,out=new Float32Array(4*n),e=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements
  const v=camera.matrixWorldInverse.elements
  for(let f=0;f<n;f++){
    const p=[0,1,2].map(k=>(position[9*f+k]+position[9*f+3+k]+position[9*f+6+k])/3)
    const a=[0,1,2].map(k=>position[9*f+3+k]-position[9*f+k]),b=[0,1,2].map(k=>position[9*f+6+k]-position[9*f+k])
    const c=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
    out[4*f]=(e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12]+1)*w/2
    out[4*f+1]=(1-e[1]*p[0]-e[5]*p[1]-e[9]*p[2]-e[13])*h/2
    // 카메라에 가까울수록 크다.
    out[4*f+2]=v[2]*p[0]+v[6]*p[1]+v[10]*p[2]+v[14]
    out[4*f+3]=(v[2]*c[0]+v[6]*c[1]+v[10]*c[2])/(Math.hypot(...c)||1)
  }
  return out
}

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
  let pixels,width,height,middle,hidden=null
  geometry.computeBoundingBox()
  const skin=.015*(geometry.boundingBox.max.y-geometry.boundingBox.min.y)
  function sample(camera,w,h){
    width=w;height=h
    target.setSize(w,h)
    if(!pixels||pixels.length!==4*w*h)pixels=new Uint8Array(4*w*h)
    middle=centers(geometry.attributes.position.array,camera,w,h)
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
  const stamp=(x,y,r,fn)=>area([x-r,y-r,x+r,y+r],(i,j)=>(i-x)**2+(j-y)**2<=r*r,fn)
  // 화면의 한 구역. within은 그 안의 점이 칠할 곳인지 알려 준다.
  function area([x0,y0,x1,y1],within,fn){
    x0=Math.max(0,x0);y0=Math.max(0,y0);x1=Math.min(width-1,x1);y1=Math.min(height-1,y1)
    for(let j=Math.floor(y0);j<=y1;j++){
      for(let i=Math.floor(x0);i<=x1;i++){
        if(!within(i,j))continue
        const k=face(i,j)
        if(k>=0&&k<n/3)fn(k)
      }
    }
    for(let f=0;f<n/3;f++){
      const cx=middle[4*f],cy=middle[4*f+1]
      if(cx<x0||cy<y0||cx>x1||cy>y1||middle[4*f+3]<-.2||hidden?.has(f)||!within(cx,cy))continue
      for(const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){
        const k=face(cx+dx,cy+dy)
        if(k<0||k>=n/3)continue
        if(middle[4*k+2]-middle[4*f+2]<skin)fn(f)
        break
      }
    }
  }
  // 숨긴 면은 그리지 않으므로 그 뒤의 면을 칠할 수 있다.
  function hide(index,faces){model.setIndex(index);hidden=faces}
  return {sample,face,stamp,area,hide}
}
