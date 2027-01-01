export const props=[
  {name:'직선 칼',type:'blade',path:[[8,54],[44,54],[44,43],[50,43],[50,50],[201,50],[231,56],[201,62],[50,62],[50,69],[44,69],[44,60],[8,60]]},
  {name:'휜 칼',type:'blade',path:[[9,70],[42,66],[41,55],[47,55],[50,61],[108,55],[164,43],[217,17],[207,36],[169,55],[111,69],[52,75],[55,82],[48,84],[45,76],[11,82]]},
  {name:'창',type:'blade',path:[[6,59],[166,59],[167,49],[188,54],[235,62],[187,71],[167,75],[166,65],[6,65]]},
  {name:'총',type:'gun',path:[[12,49],[40,47],[44,40],[87,40],[94,45],[214,45],[214,54],[101,55],[91,64],[66,64],[59,87],[44,86],[46,63],[20,72],[12,71]]},
  {name:'구멍 있는 총',type:'gun',path:[[12,43],[62,39],[68,34],[91,34],[95,39],[215,40],[219,54],[111,58],[90,80],[64,80],[60,91],[46,91],[48,66],[15,77]],hole:[[69,58],[92,57],[84,71],[65,71]]},
  {name:'방패',type:'shield',path:[[87,9],[124,5],[155,13],[151,66],[142,89],[119,111],[96,91],[84,67]]}
]
const inside=(x,y,ring)=>{
  let yes=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes
  }
  return yes
}
export function propMask(i,w=480,h=240){
  const {path,hole}=props[i]
  return Uint8Array.from({length:w*h},(_,j)=>{
    const x=(j%w+.5)*240/w,y=(Math.floor(j/w)+.5)*120/h
    return inside(x,y,path)&&!(hole&&inside(x,y,hole))?1:0
  })
}
export function propCanvas(i){
  const w=800,h=400,mask=propMask(i,w,h),c=document.createElement('canvas')
  c.width=w;c.height=h
  const ctx=c.getContext('2d'),im=ctx.createImageData(w,h)
  for(let j=0;j<mask.length;j++){
    const x=j%w,y=Math.floor(j/w),tone=y/h*.35+(x/w>.3?.22:0)
    const rgb=mask[j]?[57+129*tone,90+112*tone,119+96*tone]:[158,215,161]
    im.data.set([...rgb,255],4*j)
  }
  ctx.putImageData(im,0,0)
  return c
}
