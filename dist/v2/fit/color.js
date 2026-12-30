import {surfaces,renderView} from './project.js'

// 같은 관절 안의 좌우 한 쌍(수신기, 방열판 등)은 중심의 거울 위치까지 확인한다.
export function plates(parts){
  const rows=[]
  for(const [id,group] of Object.entries(parts))for(const mesh of group.children){
    const [surface]=surfaces({[id]:{children:[mesh]}})
    const center=[]
    for(let axis=0;axis<3;axis++){
      let lo=Infinity,hi=-Infinity
      for(let i=axis;i<surface.points.length;i+=3){
        lo=Math.min(lo,surface.points[i])
        hi=Math.max(hi,surface.points[i])
      }
      center.push((lo+hi)*.5)
    }
    rows.push({...surface,key:mesh.userData.plate,name:mesh.name,center})
  }
  for(const row of rows){
    const {id,key,name,center:[x,y,z]}=row
    if(/[LR]$/.test(id)){
      row.peer=id.slice(0,-1)+(id.endsWith('R')?'L':'R')+key.slice(id.length)
    }else if(Math.abs(x)>1e-5){
      row.peer=rows.find(b=>b.id===id&&b.name===name&&
        Math.hypot(b.center[0]+x,b.center[1]-y,b.center[2]-z)<1e-5)?.key
    }
  }
  return rows
}

const median=a=>a.sort((x,y)=>x-y)[a.length>>1]
const distance=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
const hex=([r,g,b])=>r<<16|g<<8|b
const linear=Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4)
const luminance=c=>.2126*linear[c[0]]+.7152*linear[c[1]]+.0722*linear[c[2]]
const encode=x=>Math.round(255*(x<.0031308?12.92*x:1.055*Math.min(1,x)**(1/2.4)-.055))

// 가장 무거운 색 무리 안에서만 중앙값을 구하고 그에 가장 가까운 실제 관측색을 고른다.
function mode(samples,radius){
  let best=0,peak
  for(const center of samples){
    let weight=0
    for(const s of samples)if(distance(center.color,s.color)<=radius**2)weight+=s.weight
    if(weight>best){best=weight;peak=center}
  }
  const group=samples.filter(s=>distance(s.color,peak.color)<=radius**2)
  const target=[0,1,2].map(channel=>{
    const sorted=group.slice().sort((a,b)=>a.color[channel]-b.color[channel])
    let remaining=best/2
    for(const s of sorted)if((remaining-=s.weight)<=0)return s.color[channel]
  })
  const color=group.reduce((a,b)=>distance(a.color,target)<=distance(b.color,target)?a:b).color
  return {color,group,weight:best}
}

function representative(bins){
  // 양자화는 후보 수만 줄인다. 반환값은 칸의 중심색이 아니다.
  const top=[...bins.values()].sort((a,b)=>b.weight-a.weight).slice(0,64)
  const peak=mode(top,26)
  const level=luminance(peak.color)
  const normal=peak.group.filter(s=>{
    const y=luminance(s.color)
    return y>=level*.55-.003&&y<=level*1.45+.003
  })
  return mode(normal,26).color
}

// 전경·메시 ID 양쪽의 경계 띠를 제거한다. 화소는 디코딩한 사진 좌표에서 직접 읽는다.
export function observe(list,matrices,view){
  const {width:w,height:h,mask,rgba}=view
  if(rgba.length!==4*w*h)throw Error('사진 화소 수가 맞지 않습니다.')
  const incidence=new Float32Array(w*h)
  const {owner}=renderView(list,matrices,view,incidence)
  const margin=Math.max(1,Math.round(Math.max(w,h)/256))
  const bins=list.map(()=>new Map()),areas=new Float64Array(list.length)
  const support=new Uint32Array(list.length)
  // 한 시점만 허용할지는 AI가 잘라낸 영역과 무관하게 기하학적 가시성으로 판단한다.
  for(let k=0;k<owner.length;k++){
    if(owner[k]&&incidence[k]>=.25)support[owner[k]-1]++
    if(!mask[k])owner[k]=0
  }
  for(let y=margin;y<h-margin;y++)for(let x=margin;x<w-margin;x++){
    const k=y*w+x,id=owner[k],cos=incidence[k]
    if(!id||cos<.25)continue
    let clean=true
    for(let d=1;d<=margin;d++){
      const a=d*w,b=Math.round(d*Math.SQRT1_2)
      if(owner[k-d]!==id||owner[k+d]!==id||owner[k-a]!==id||owner[k+a]!==id||
        owner[k-b*(w+1)]!==id||owner[k+b*(w+1)]!==id||
        owner[k-b*(w-1)]!==id||owner[k+b*(w-1)]!==id){
        clean=false
        break
      }
    }
    if(!clean)continue
    const r=rgba[4*k],g=rgba[4*k+1],b=rgba[4*k+2]
    const slot=(r>>4)*256+(g>>4)*16+(b>>4)
    const palette=bins[id-1],weight=cos*cos
    let bin=palette.get(slot)
    if(!bin){
      bin={color:[r,g,b],weight:0}
      palette.set(slot,bin)
    }
    bin.weight+=weight
    areas[id-1]+=weight
  }
  const unit=(Math.max(w,h)/512)**2
  return bins.map((palette,i)=>({
    area:areas[i]/unit,support:support[i]/unit,
    color:areas[i]>=12*unit?representative(palette):null
  }))
}

// 같은 판을 본 사진끼리의 상대 노출만 보정한다. 채널별 화이트 밸런스는 추정하지 않는다.
function exposure(observations){
  const levels=observations[0].map((_,i)=>{
    const values=observations.map(row=>row[i]).filter(s=>s.color&&s.area>=30).map(s=>luminance(s.color))
    return values.length>=3?median(values):0
  })
  return observations.map(row=>{
    const ratios=[]
    row.forEach(({color,area},i)=>{
      if(!color||area<30||levels[i]<.02)return
      ratios.push(levels[i]/Math.max(.01,luminance(color)))
    })
    return ratios.length<5?1:Math.max(.65,Math.min(1.55,median(ratios)))
  })
}

export function combine(list,observations){
  const gains=exposure(observations),colors={}
  list.forEach(({key},i)=>{
    const samples=[]
    let visible=0,total=0
    observations.forEach((row,j)=>{
      const {color,area,support}=row[i]
      if(support>=32)visible++
      if(!color)return
      const weight=Math.sqrt(area)
      // 무채색 확산광에서 금속 재질의 감쇠를 완만하게 보상한다.
      samples.push({color:color.map(c=>encode(linear[c]*gains[j]*1.15)),weight})
      total+=weight
    })
    if(!samples.length)return
    const best=mode(samples,48)
    if(best.group.length<2&&(samples.length!==1||visible>1||total**2<120))return
    if(best.weight<total*.6)return
    colors[key]={hex:hex(best.color),source:'photo'}
  })
  for(const {key,peer} of list){
    if(!colors[key]&&colors[peer]?.source==='photo')colors[key]={hex:colors[peer].hex,source:'mirror'}
  }
  return colors
}

export function photoColors({parts,matrices,images},progress){
  const list=plates(parts)
  const observations=images.map((view,i)=>{
    const row=observe(list,matrices,view)
    progress?.('사진 색 확인',(i+1)/images.length)
    return row
  })
  return combine(list,observations)
}
