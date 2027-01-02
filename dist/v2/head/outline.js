// 사진에서 머리 색이 이어진 영역을 찾는다. 머리의 폭과 높이는 정면, 앞뒤 길이는 위에서 찍은 사진이 알려 준다.
const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1]

export function project({matrix:m,width,height},x,y,z){
  const w=m[3]*x+m[7]*y+m[11]*z+m[15]
  return [width*.5*(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/w),height*.5*(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/w),w]
}
const line=Float32Array.from({length:256},(_,v)=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4)
const root=t=>t>.008856?Math.cbrt(t):7.787*t+16/116
export function lab(rgba,i){
  const r=line[rgba[4*i]],g=line[rgba[4*i+1]],b=line[rgba[4*i+2]]
  const x=root((.4124*r+.3576*g+.1805*b)/.9505),y=root(.2126*r+.7152*g+.0722*b),z=root((.0193*r+.1192*g+.9505*b)/1.089)
  // 어두운 쪽은 색이 옅게 재어지므로 밝기로 나눠 같은 장갑의 그늘을 맞춘다.
  const l=116*y-16,k=60/Math.max(28,l)
  return [l,500*(x-y)*k,200*(y-z)*k]
}
// 그늘이 져도 같은 장갑으로 보도록 밝기는 덜 본다. 흰색과 검정은 밝기로만 갈리므로 더 본다.
export const apart=(a,b)=>Math.hypot((Math.hypot(b[1],b[2])<12?.4:.25)*(a[0]-b[0]),a[1]-b[1],a[2]-b[2])

// 화소 목록에서 가장 많은 색. 눈과 이마 장식처럼 적은 색에 끌려가지 않는다.
export function mainColour(view,pixels){
  const list=pixels.map(i=>lab(view.rgba,i))
  let best=null,most=0
  for(let k=0;k<list.length;k+=Math.max(1,list.length/80|0)){
    const near=list.filter(c=>apart(c,list[k])<12)
    if(near.length>most){most=near.length;best=near}
  }
  return best&&{colour:[0,1,2].map(j=>median(best.map(c=>c[j]))),share:most/list.length}
}
// 머리에 넓게 쓰인 색들. 이마의 붉은 장식처럼 기본 색과 다른 부분을 윗면에서도 찾게 한다.
export function palette(view,pixels,first){
  const out=[first]
  let rest=pixels
  for(let k=0;k<3;k++){
    rest=rest.filter(i=>out.every(c=>apart(lab(view.rgba,i),c)>=20))
    if(rest.length<.12*pixels.length)break
    const next=mainColour(view,rest)
    if(next.share*rest.length<.1*pixels.length)break
    out.push(next.colour)
  }
  return out
}
// 씨앗에서 시작해 같은 색이 이어지는 만큼 넓힌다. inside 밖으로는 나가지 않는다.
// 색은 하나나 여럿이다.
export function grow(view,seeds,colour,{inside,limit=20,jump=1,shade=true}){
  const colours=typeof colour[0]==='number'?[colour]:colour
  const {width:w,height:h,mask,rgba}=view,out=new Uint8Array(w*h),queue=[]
  // jump는 부품 사이의 가는 그늘을 건너뛰는 화소 수다.
  // 빛이 서서히 변하는 면은 기준 색에서 조금 더 멀어져도 따라간다.
  const same=(i,from)=>{
    if(!mask[i])return false
    const c=lab(rgba,i)
    return colours.some(k=>{
      const d=apart(c,k)
      return d<limit||shade&&from!==undefined&&d<(Math.hypot(k[1],k[2])>12?1.9:1.3)*limit&&apart(c,lab(rgba,from))<3.5
    })
  }
  for(const i of seeds)if(!out[i]&&same(i)){out[i]=1;queue.push(i)}
  for(let t=0;t<queue.length;t++){
    const i=queue[t],x=i%w,y=i/w|0
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])for(let n=1;n<=jump;n++){
      const u=x+a*n,v=y+b*n,k=v*w+u
      if(u<0||v<0||u>=w||v>=h||!inside(u,v)||!mask[k])break
      if(out[k])break
      if(!same(k,n>1?undefined:i))continue
      out[k]=1;queue.push(k);break
    }
  }
  return {mask:out,pixels:queue}
}
// 상자 안에서 바깥으로 이어지지 않는 색 덩어리는 눈이나 이마 장식이다. 머리에 넣는다.
export function enclose(view,own,{x0,x1,y0,y1}){
  const {width:w,mask}=view,seen=own.slice(),inside=(x,y)=>x>=x0&&x<=x1&&y>=y0&&y<=y1
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=y*w+x
    if(seen[i]||!mask[i])continue
    const {pixels}=grow(view,[i],lab(view.rgba,i),{inside:(u,v)=>inside(u,v)&&!seen[v*w+u],limit:14})
    let out=false
    for(const k of pixels){
      seen[k]=1
      const u=k%w,v=k/w|0
      if(u===x0||u===x1||v===y1)out=true
    }
    if(!out)for(const k of pixels)own[k]=1
  }
  // 윤곽 안에 남은 잔구멍을 메운다.
  const open=new Uint8Array(own.length),queue=[]
  for(let y=y0-1;y<=y1+1;y++)for(let x=x0-1;x<=x1+1;x++)if(x<x0||x>x1||y<y0||y>y1){open[y*w+x]=1;queue.push(y*w+x)}
  for(let t=0;t<queue.length;t++){
    const i=queue[t],x=i%w,y=i/w|0
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])if(inside(x+a,y+b)){
      const k=(y+b)*w+x+a
      if(!open[k]&&!own[k]){open[k]=1;queue.push(k)}
    }
  }
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(!open[y*w+x])own[y*w+x]=1
  return own
}
// 이어진 덩어리 가운데 값이 가장 큰 것만 남긴다.
export function keep({mask,pixels},w,value,jump=1){
  const steps=[]
  for(let n=1;n<=jump;n++)steps.push(n,-n,n*w,-n*w)
  const seen=new Uint8Array(mask.length)
  let best=[],score=-1
  for(const s of pixels)if(!seen[s]){
    const list=[s];seen[s]=1
    for(let t=0;t<list.length;t++)for(const d of steps){const k=list[t]+d;if(mask[k]&&!seen[k]){seen[k]=1;list.push(k)}}
    const v=value(list)
    if(v>score){score=v;best=list}
  }
  const out=new Uint8Array(mask.length)
  for(const i of best)out[i]=1
  return {mask:out,pixels:best}
}
