// 파츠 칠하기에서 면의 묶음을 고르는 계산. 화면이 없어 Node에서 그대로 시험한다.
// near는 weld()의 이웃 표다. 면마다 세 칸이고 값은 맞닿은 변의 번호, 없으면 -1이다.
const neighbour=(near,f,k)=>near[3*f+k]<0?-1:near[3*f+k]/3|0

// 누른 면과 같은 파츠로 이어진 면 전체
export function connected(near,labels,start){
  const seen=new Set([start]),list=[start]
  for(let q=0;q<list.length;q++)for(let k=0;k<3;k++){
    const g=neighbour(near,list[q],k)
    if(g<0||seen.has(g)||labels[g]!==labels[start])continue
    seen.add(g);list.push(g)
  }
  return list
}

export function areas(position){
  const out=new Float64Array(position.length/9)
  for(let f=0;f<out.length;f++){
    const p=9*f,[a,b,c,d,e,g]=[3,4,5,6,7,8].map((k,i)=>position[p+k]-position[p+i%3])
    out[f]=Math.hypot(b*g-c*e,c*d-a*g,a*e-b*d)/2
  }
  return out
}

// 본체에서 떨어진 작은 조각을 가장 길게 맞닿은 이웃 파츠로 보낸다. 바꿀 [면, 파츠]와 조각 수를 돌려준다.
// 직접 칠한 면이 든 조각과 어디에도 닿지 않은 조각은 그대로 둔다.
export function tidy(near,labels,size,keep=()=>false,limit=.006){
  const next=Uint8Array.from(labels),total=size.reduce((a,b)=>a+b,0)
  let moved=0
  for(let pass=0;pass<3;pass++){
    const seen=new Uint8Array(next.length),chunks=[],main=new Map()
    for(let f=0;f<next.length;f++)if(!seen[f]){
      const faces=connected(near,next,f),chunk={faces,part:next[f],area:0}
      for(const g of faces){seen[g]=1;chunk.area+=size[g]}
      chunks.push(chunk)
      if(!(main.get(chunk.part)?.area>=chunk.area))main.set(chunk.part,chunk)
    }
    let changed=0
    for(const c of chunks.sort((a,b)=>a.area-b.area)){
      if(main.get(c.part)===c||c.area>limit*total||c.faces.some(keep))continue
      const touch=new Map()
      for(const f of c.faces)for(let k=0;k<3;k++){
        const g=neighbour(near,f,k)
        if(g>=0&&next[g]!==c.part)touch.set(next[g],(touch.get(next[g])??0)+Math.sqrt(size[g]))
      }
      if(!touch.size)continue
      const [to]=[...touch].reduce((a,b)=>b[1]>a[1]?b:a)
      for(const f of c.faces)next[f]=to
      changed++
    }
    moved+=changed
    if(!changed)break
  }
  const entries=[]
  next.forEach((part,f)=>{if(part!==labels[f])entries.push([f,part])})
  return {entries,count:moved}
}

// 면마다 좌우를 뒤집었을 때 가장 가까운 면. 반대쪽에 맞는 면이 없으면 -1이다.
export function mirror(position,normal,axis,height){
  const n=position.length/9,cell=.02*height,cells=new Map(),mid=new Float32Array(3*n),out=new Int32Array(n).fill(-1)
  const key=(x,y,z)=>(Math.floor(x/cell)+512)*1048576+(Math.floor(y/cell)+512)*1024+Math.floor(z/cell)+512
  for(let f=0;f<n;f++){
    for(let k=0;k<3;k++)mid[3*f+k]=(position[9*f+k]+position[9*f+3+k]+position[9*f+6+k])/3
    const id=key(mid[3*f],mid[3*f+1],mid[3*f+2])
    cells.has(id)?cells.get(id).push(f):cells.set(id,[f])
  }
  const side=(f,k)=>normal[9*f+k]+normal[9*f+3+k]+normal[9*f+6+k]
  for(let f=0;f<n;f++){
    const x=2*axis-mid[3*f],y=mid[3*f+1],z=mid[3*f+2]
    const [nx,ny,nz]=[-side(f,0),side(f,1),side(f,2)]
    let best=Infinity
    for(let r=1;r<=2&&best===Infinity;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++)for(let k=-r;k<=r;k++)
      for(const g of cells.get(key(x+i*cell,y+j*cell,z+k*cell))??[]){
        // 얇은 판의 앞뒤가 섞이지 않도록 같은 쪽을 보는 면만 고른다.
        if(nx*side(g,0)+ny*side(g,1)+nz*side(g,2)<=0)continue
        const d=(mid[3*g]-x)**2+(mid[3*g+1]-y)**2+(mid[3*g+2]-z)**2
        if(d<best){best=d;out[f]=g}
      }
  }
  return out
}
// 오른쪽 파츠와 왼쪽 파츠의 번호를 바꾼다. 가운데 파츠는 그대로다.
export const opposite=(keys,i)=>{
  const k=keys[i],s=/[RL]$/.exec(k)?.[0],j=s?keys.indexOf(k.slice(0,-1)+(s==='R'?'L':'R')):i
  return j<0?i:j
}

// 닫힌 선 안쪽인지 알려 주는 함수. 가로줄마다 한 번만 계산한다.
export function inside(points){
  const rows=new Map()
  return (x,y)=>{
    if(!rows.has(y)){
      const cut=[]
      points.forEach(([ax,ay],i)=>{
        const [bx,by]=points[(i+1)%points.length]
        if((ay>y)!==(by>y))cut.push(ax+(y-ay)*(bx-ax)/(by-ay))
      })
      rows.set(y,cut.sort((a,b)=>a-b))
    }
    let n=0
    for(const c of rows.get(y)){if(c>x)break;n++}
    return n%2===1
  }
}
