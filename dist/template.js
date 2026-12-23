// Normalised portrait regions. Only the fitted dimensions and colour samples
// go into the build. No source photo is needed after assembly.
export function portraitParts({width:w,height:h,data},{x=.5,neck=.411,span=.64}={}){
 function zone(a,b,c,d,test=()=>true){
  let n=0,count=0,r=0,g=0,l=0,extent=0
  const X=u=>Math.max(0,Math.min(w,Math.round(w*(x+u*span))))
  for(let y=Math.max(0,Math.floor(b*h));y<Math.min(h,d*h);y++)for(let i=X(a);i<X(c);i++){
   const j=4*(y*w+i),R=data[j],G=data[j+1],B=data[j+2]
   n++
   if(data[j+3]<120||!test(R,G,B))continue
   count++;r+=R;g+=G;l+=B;extent=Math.max(extent,Math.abs(i/w-x)/span)
  }
  return {share:count/(n||1),extent,rgb:f=>count?[r,g,l].map(t=>Math.round(t/count)):f}
 }
 const gold=(r,g,b)=>r>148&&g>100&&g>b+48&&r>b+65
 const red=(r,g,b)=>r>100&&r>g*1.6&&r>b*1.35
 const bright=(r,g,b)=>Math.min(r,g,b)>168
 const blue=(r,g,b)=>b>r+38&&b>g+26&&b>110
 const face=(a,b,c,d,t)=>zone(a,b*neck,c,d*neck,t)
 const chest=(a,b,c,d,t)=>zone(a,neck+b*.51,c,neck+d*.51,t)
 const fin=face(-.43,.08,.43,.59,gold),chin=face(-.11,.78,.11,1,red),gem=face(-.11,.22,.11,.62,red)
 const eyes=face(-.15,.5,.15,.78,gold),white=face(-.18,.12,.18,.78,bright).rgb([226,231,242])
 const brow=face(-.1,.12,.1,.44,blue)
 const goldV=fin.share>.012,wide=goldV&&fin.extent>.33
 const yellow=zone(-.46,0,.46,.89,gold).rgb([246,194,59])
 const dark=[23,28,42],steel=[115,132,159],ruby=zone(-.1,.1,.1,neck,red).rgb([194,37,47]).map((v,i)=>i?v:Math.max(v,183))
 const eye=wide?[57,208,161]:eyes.share>.006?[255,219,71]:gem.share>.015?[57,208,161]:[94,71,166]
 const head={prongs:goldV?4:2,reach:wide?100:goldV?104:86,slim:chin.share<.09&&!(goldV&&!wide),angle:wide?136:145}
 const lens=face(-.2,.37,.2,.91,(r,g,b)=>r>149&&r-g>48&&b-g>23)
 const olive=face(-.24,.1,.24,.96,(r,g,b)=>g>r+5&&g>b+6)
 if(lens.share>.003&&olive.share>.085){
  head.mono=true
  white.splice(0,3,...olive.rgb(white))
  eye.splice(0,3,...lens.rgb(eye))
 }
 const trim=chest(-.18,0,.18,.21,gold),center=chest(-.11,.34,.11,.92,red)
 const side=chest(-.48,.03,.48,.38,blue),vents=chest(-.44,.04,.44,.38,gold)
 const lower=chest(-.38,.68,.38,.98,red)
 const frame=vents.share>.2&&side.share<.5,split=center.share>.19,graphite=side.share<.08&&!frame
 const base=graphite?chest(-.32,.05,.32,.25,(r,g,b)=>r<105&&b<135).rgb([55,67,87]):side.rgb([53,90,191])
 const core=split?center.rgb(ruby):base
 const flank=split?white:frame?dark:lower.share>.1?lower.rgb(ruby):graphite?chest(-.4,.62,.4,.99,blue).rgb(dark):dark
 const goldSlots=chest(-.42,.39,.42,.78,gold).share>.035
 const glass=chest(-.105,0,.105,.22,(r,g,b)=>g>r+28&&g>b*.91&&g>62)
 const cockpit=glass.share>.09
 const lowerPaint=chest(-.42,.38,.42,.77,red)
 const body={window:cockpit,frame,split,stripe:graphite&&center.share>.035,slats:frame?0:split?1:goldSlots?3:2,depth:split?1.04:frame?1.1:1}
 function part(name,template,palette,ratio,paths){
  const rgba=new Uint8Array(8*8*4)
  for(let i=0;i<64;i++)rgba.set([...palette[i%8],255],4*i)
  const color='#'+palette[0].map(v=>v.toString(16).padStart(2,'0')).join('')
  return {name,k:0,shape:{paths:[paths],panels:[],box:[0,0,ratio*100,100],autoFit:[ratio,1],color,
   skin:{W:8,H:8,rgba,rows:Array.from({length:8},()=>[0,1]),template}}}
 }
 return [part('head',head,[white,dark,wide?yellow:white,(gem.share>.015||goldV)?ruby:white,eye,head.slim?white:ruby,yellow,brow.rgb(steel)],head.slim?.91:.98,[[0,0],[320,230],[500,90],[680,230],[1000,0],[830,400],[770,880],[500,1000],[230,880],[170,400]]),
 part('chest',body,[base,dark,trim.share>.06?yellow:steel,core,goldSlots||frame?yellow:steel,cockpit&&lowerPaint.share>.08?lowerPaint.rgb(flank):flank,graphite?ruby:center.rgb(ruby),glass.rgb(steel)],frame?1.33:1.23,[[60,0],[940,0],[1000,430],[830,860],[590,1000],[410,1000],[170,860],[0,430]])]
}
