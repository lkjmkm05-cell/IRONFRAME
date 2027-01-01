// 보는 방향에 가까운 사진을 그대로 입히기 위한 자료.
// 윤곽으로 만든 모양은 오목한 깊이를 모르므로 한 장의 텍스처로 구우면 비스듬히 볼 때 무늬가 끌린다.
// 찍은 방향에 가까울수록 그 사진을 투영한 그림은 깊이가 틀려도 실제와 같다.
const cols=3,gutter=8,speck=80

// 면마다 어느 사진에 또렷이 보이는지를 비트로 적는다. bake.js가 이미 계산한 깊이를 쓴다.
export function sight({index,flat,points,near},cams){
  const faces=index.length/3,bits=new Uint16Array(faces),state=new Uint8Array(faces)
  cams.forEach((c,l)=>{
    if(!c.confidence)return
    const {xy,depth,room,width:w,height:h,eye}=c
    state.fill(0)
    for(let f=0;f<faces;f++){
      const v=[3*index[3*f],3*index[3*f+1],3*index[3*f+2]]
      const at=k=>eye[k]-(points[v[0]+k]+points[v[1]+k]+points[v[2]+k])/3
      if(flat[3*f]*at(0)+flat[3*f+1]*at(1)+flat[3*f+2]*at(2)<=0)continue
      let seen=true
      for(const [a,b,g] of [[1/3,1/3,1/3],[.8,.1,.1],[.1,.8,.1],[.1,.1,.8]]){
        const x=a*xy[v[0]]+b*xy[v[1]]+g*xy[v[2]],y=a*xy[v[0]+1]+b*xy[v[1]+1]+g*xy[v[2]+1],d=a*xy[v[0]+2]+b*xy[v[1]+2]+g*xy[v[2]+2]
        const k=(y|0)*w+(x|0)
        if(x<0||y<0||x>=w||y>=h||room[k]<1){seen=false;break}
        if(depth[k]/d-1>.012)seen=false
      }
      state[f]=seen?1:2
    }
    // 보이는 면에 둘러싸인 몇 면만 가려졌다고 하면 다른 사진의 색이 조각처럼 박힌다. 함께 이 사진을 쓴다.
    for(let f=0;f<faces;f++)if(state[f]===2){
      const group=[f]
      let touch=0,edge=0
      state[f]=3
      for(const g of group)for(let k=3*g;k<3*g+3;k++){
        const other=near[k]<0?-1:near[k]/3|0
        if(other<0)continue
        edge++
        if(state[other]===1)touch++
        else if(state[other]===2){state[other]=3;group.push(other)}
      }
      if(group.length<=speck&&touch>=.3*edge)for(const g of group)state[g]=1
    }
    for(let f=0;f<faces;f++)if(state[f]===1)bits[f]|=1<<l
  })
  return bits
}

// 기체 밖의 배경은 가까운 기체 색으로 덮어, 경계나 축소본에서 배경색이 비치지 않게 한다.
function cover(pixels,filled,w,h,steps){
  let edge=[]
  for(let i=0;i<filled.length;i++)if(filled[i])edge.push(i)
  for(let step=0;step<steps&&edge.length;step++){
    const next=[]
    for(const i of edge){
      const x=i%w
      for(const j of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<filled.length&&!filled[j]){
        filled[j]=1
        pixels.copyWithin(4*j,4*i,4*i+3)
        next.push(j)
      }
    }
    edge=next
  }
}

// 사진을 3열로 모으고, 기체 좌표를 그 안의 위치로 바로 보내는 행렬을 만든다.
export function sheet(cams,limit=4096){
  const rows=Math.ceil(cams.length/cols)
  const boxes=cams.map(({photo:{x,y,width,height,scale}})=>({x:x/scale,y:y/scale,w:width/scale,h:height/scale}))
  const wide=Math.max(...boxes.map(b=>b.w)),high=Math.max(...boxes.map(b=>b.h))
  const scale=Math.min(Math.max(...cams.map(c=>c.photo.scale)),(limit/cols-2*gutter)/wide,(limit/rows-2*gutter)/high)
  const cw=Math.ceil(wide*scale)+2*gutter,ch=Math.ceil(high*scale)+2*gutter,width=cols*cw,height=rows*ch
  const data=new Uint8ClampedArray(4*width*height).fill(96)
  for(let i=3;i<data.length;i+=4)data[i]=255
  // 기체가 실제로 찍힌 픽셀. 덮어 칠한 배경은 뺀다.
  const inside=new Uint8Array(width*height)
  // 사진의 좌표를 모음 안의 좌표로 보내는 [가로 배율, 세로 배율, 가로 자리, 세로 자리]. 얼굴 칸을 겹칠 때 쓴다.
  const places=[]
  const matrices=cams.map((c,l)=>{
    const {photo:p,mask,room,width:w,height:h,matrix:m}=c,box=boxes[l],gain=c.gain??[1,1,1]
    const cell=new Uint8ClampedArray(4*cw*ch),filled=new Uint8Array(cw*ch)
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
      const X=(x+.5-gutter)/scale+box.x,Y=(y+.5-gutter)/scale+box.y,k=(Y|0)*w+(X|0)
      if(X<0||Y<0||X>=w||Y>=h||!mask[k]||room[k]<1)continue
      const u=X*p.scale-p.x-.5,v=Y*p.scale-p.y-.5,i=Math.floor(u),j=Math.floor(v)
      if(i<0||j<0||i>=p.width-1||j>=p.height-1)continue
      const s=u-i,t=v-j,a=4*(j*p.width+i),d=4*p.width,o=4*(y*cw+x)
      for(let q=0;q<3;q++)cell[o+q]=gain[q]*((p.data[a+q]*(1-s)+p.data[a+4+q]*s)*(1-t)+(p.data[a+d+q]*(1-s)+p.data[a+d+4+q]*s)*t)
      filled[y*cw+x]=1
    }
    const x0=l%cols*cw,y0=Math.floor(l/cols)*ch
    for(let y=0;y<ch;y++)inside.set(filled.subarray(y*cw,(y+1)*cw),(y0+y)*width+x0)
    cover(cell,filled,cw,ch,12)
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++)if(filled[y*cw+x]){
      const o=4*(y*cw+x)
      data.set(cell.subarray(o,o+3),4*((y0+y)*width+x0+x))
    }
    // 화면 좌표 = 투영/w. u와 v는 w를 곱한 채로 두고 셰이더에서 나눈다.
    const ku=scale/width,kv=scale/height,bu=(x0+gutter)/width-box.x*ku,bv=(y0+gutter)/height-box.y*kv
    places.push([ku,kv,bu,bv])
    const out=new Array(16).fill(0)
    for(let i=0;i<16;i+=4){
      const W=m[i+3]
      out[i]=ku*w/2*(m[i]+W)+bu*W
      out[i+1]=kv*h/2*(W-m[i+1])+bv*W
      out[i+3]=W
    }
    return out
  })
  return {data,width,height,matrices,inside,places,scale}
}
export function facing(points,cams){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  for(let i=0;i<points.length;i++){lo[i%3]=Math.min(lo[i%3],points[i]);hi[i%3]=Math.max(hi[i%3],points[i])}
  const center=lo.map((v,i)=>(v+hi[i])/2)
  return {center,toward:cams.map(({eye})=>{
    const d=eye.map?.((v,i)=>v-center[i])??[0,1,2].map(i=>eye[i]-center[i]),n=Math.hypot(...d)
    return Array.from(d,v=>v/n)
  })}
}
