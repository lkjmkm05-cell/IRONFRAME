import {Matrix4,Vector3} from '../../t.js'

// 부품별 중복 꼭짓점을 합쳐 반복 투영 비용을 줄인다.
export function surfaces(parts){
  const list=[]
  for(const [id,group] of Object.entries(parts)){
    if(!group.children.length)continue
    const points=[],indices=[],lookup=new Map(),p=new Vector3()
    for(const mesh of group.children){
      mesh.updateMatrix()
      const {index,attributes:{position}}=mesh.geometry
      for(let i=0;i<(index?.count??position.count);i++){
        p.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(mesh.matrix)
        const key=p.toArray().join(',')
        if(!lookup.has(key)){
          lookup.set(key,points.length/3)
          points.push(...p)
        }
        indices.push(lookup.get(key))
      }
    }
    list.push({id,points,indices,screen:new Float64Array(points.length)})
  }
  return list
}

// 최근접 깊이와 부품 번호를 기록해 가려진 부품이 윤곽에 투표하지 못하게 한다.
export function renderView(list,transforms,view,incidence){
  const {width:w,height:h,matrix}=view
  const depth=new Float32Array(w*h),owner=new Uint8Array(w*h)
  const camera=new Matrix4().fromArray(matrix)
  const clip=new Matrix4()
  // 색을 측정할 때만 삼각형의 역깊이 기울기에서 면과 시선 사이의 코사인을 구한다.
  const focal=incidence?h*Math.hypot(matrix[1],matrix[5],matrix[9])/2:0
  for(let part=0;part<list.length;part++){
    const {id,points,indices,screen:p}=list[part]
    const m=clip.multiplyMatrices(camera,transforms[id]).elements
    for(let i=0;i<points.length;i+=3){
      const x=points[i],y=points[i+1],z=points[i+2]
      const d=1/(m[3]*x+m[7]*y+m[11]*z+m[15])
      p[i]=w*.5*(1+d*(m[0]*x+m[4]*y+m[8]*z+m[12]))-.5
      p[i+1]=h*.5*(1-d*(m[1]*x+m[5]*y+m[9]*z+m[13]))-.5
      p[i+2]=d
    }
    for(let t=0;t<indices.length;t+=3){
      const a=3*indices[t],b=3*indices[t+1],c=3*indices[t+2]
      const x=p[a],y=p[a+1],u=p[b]-x,v=p[b+1]-y,r=p[c]-x,s=p[c+1]-y
      const det=u*s-v*r
      if(Math.abs(det)<1e-8)continue
      let cosine
      if(incidence){
        const du=p[b+2]-p[a+2],dv=p[c+2]-p[a+2]
        const nx=focal*(du*s-dv*v)/det,ny=focal*(dv*u-du*r)/det
        const q=(x+(u+r)/3+.5-w/2)/focal,l=(y+(v+s)/3+.5-h/2)/focal
        const d=p[a+2]+(du+dv)/3
        cosine=d/(Math.hypot(nx,ny,d-q*nx-l*ny)*Math.hypot(1,q,l))
      }
      const left=Math.max(0,Math.ceil(Math.min(x,p[b],p[c])))
      const right=Math.min(w-1,Math.floor(Math.max(x,p[b],p[c])))
      const top=Math.max(0,Math.ceil(Math.min(y,p[b+1],p[c+1])))
      const bottom=Math.min(h-1,Math.floor(Math.max(y,p[b+1],p[c+1])))
      for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
        const f=((i-x)*s-(j-y)*r)/det
        const g=((j-y)*u-(i-x)*v)/det
        if(f<0||g<0||f+g>1)continue
        const k=j*w+i,d=p[a+2]*(1-f-g)+p[b+2]*f+p[c+2]*g
        if(d>depth[k]){
          owner[k]=part+1
          depth[k]=d
          if(incidence)incidence[k]=cosine
        }
      }
    }
  }
  return {owner,depth}
}
