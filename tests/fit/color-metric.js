// sRGB(D65) → CIELAB. 색상차 가중치는 표준 조건 kL=kC=kH=1.
function lab(hex){
  const [r,g,b]=[16,8,0].map(shift=>{
    const c=(hex>>shift&255)/255
    return c<=.04045?c/12.92:((c+.055)/1.055)**2.4
  })
  const f=x=>x>(6/29)**3?Math.cbrt(x):x/3*(29/6)**2+4/29
  const x=f((.4124564*r+.3575761*g+.1804375*b)/.95047)
  const y=f(.2126729*r+.7151522*g+.072175*b)
  const z=f((.0193339*r+.119192*g+.9503041*b)/1.08883)
  return [116*y-16,500*(x-y),200*(y-z)]
}

export function deltaE00([l1,a1,b1],[l2,a2,b2]){
  const rad=Math.PI/180
  const factor=c=>Math.sqrt(c**7/(c**7+25**7))
  const g=(1-factor((Math.hypot(a1,b1)+Math.hypot(a2,b2))/2))/2
  const hue=(b,a)=>(Math.atan2(b,a)/rad+360)%360
  const x=a1*(1+g),y=a2*(1+g)
  const c1=Math.hypot(x,b1),c2=Math.hypot(y,b2)
  const h1=hue(b1,x),h2=hue(b2,y)
  const c=(c1+c2)/2,l=(l1+l2)/2
  let dh=h2-h1,h=(h1+h2)/2
  if(c1*c2===0){dh=0;h=h1+h2}
  else if(Math.abs(dh)>180){dh+=dh>0?-360:360;h+=h<180?180:-180}
  const cos=t=>Math.cos(rad*t)
  const t=1-.17*cos(h-30)+.24*cos(2*h)+.32*cos(3*h+6)-.2*cos(4*h-63)
  const dl=(l2-l1)/(1+.015*(l-50)**2/Math.sqrt(20+(l-50)**2))
  const dc=(c2-c1)/(1+.045*c)
  const dH=2*Math.sqrt(c1*c2)*Math.sin(dh*rad/2)/(1+.015*c*t)
  const rt=-2*factor(c)*Math.sin(60*rad*Math.exp(-(((h-275)/25)**2)))
  return Math.sqrt(dl*dl+dc*dc+dH*dH+rt*dc*dH)
}

export function errors({ids,paint,views,names},colors={}){
  const counts=views.map(v=>{
    const pixels=new Uint32Array(256)
    for(const id of v.labels)pixels[id]++
    return pixels
  })
  const rows=[]
  ids.forEach((key,i)=>{
    const areas=counts.map(c=>c[i+1])
    if(areas.filter(n=>n>=64).length<2&&Math.max(...areas)<256)return
    const sample=colors[key]
    const correct=paint[key]
    const error=sample?deltaE00(lab(correct),lab(sample.hex)):null
    rows.push({key,name:names[key],correct,...sample,error})
  })
  return rows
}

export function summarize(rows){
  const values=rows.map(row=>row.error).filter(e=>e!==null).sort((x,y)=>x-y)
  const n=values.length
  return {total:rows.length,count:n,coverage:n/rows.length,
    mean:n?values.reduce((a,b)=>a+b,0)/n:null,p90:values[Math.ceil(.9*n)-1]??null,
    within15:n?values.filter(e=>e<=15).length/n:null,
    over25:n?values.filter(e=>e>25).length/n:null}
}
