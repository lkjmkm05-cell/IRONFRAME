// Pixel boundaries -> simplified closed paths. Coordinates normalized to the tight box.
function reduce(points,epsilon){
 const keep=new Set([0,points.length-1]),stack=[[0,points.length-1]]
 while(stack.length){
  const [a,b]=stack.pop(),[x,y]=points[a],dx=points[b][0]-x,dy=points[b][1]-y
  let max=epsilon*epsilon,j=-1
  for(let i=a+1;i<b;i++){
   const u=points[i][0]-x,v=points[i][1]-y,t=Math.max(0,Math.min(1,(u*dx+v*dy)/(dx*dx+dy*dy||1)))
   const d=(u-t*dx)**2+(v-t*dy)**2
   if(d>max){max=d;j=i}
  }
  if(j>0){keep.add(j);stack.push([a,j],[j,b])}
 }
 return points.filter((_,i)=>keep.has(i)).slice(0,-1)
}
export function outline(mask,w,h){
 const edges=new Map(),stride=w+1
 let l=w,r=0,t=h,b=0,n=0
 function add(a,z){if(!edges.has(a))edges.set(a,[]);edges.get(a).push(z)}
 for(let i=0;i<mask.length;i++)if(mask[i]){
  const x=i%w,y=i/w|0,a=x+y*stride
  n++;l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1)
  if(!mask[i-w])add(a,a+1)
  if(x===w-1||!mask[i+1])add(a+1,a+stride+1)
  if(!mask[i+w])add(a+stride+1,a+stride)
  if(!x||!mask[i-1])add(a+stride,a)
 }
 if(n<16||r-l<3||b-t<3)return null
 const loops=[]
 for(const start of edges.keys()){
  while(edges.get(start)?.length){
   let a=start,area=0
   const pts=[]
   do{
    const x=a%stride,y=a/stride|0,z=edges.get(a).pop()
    pts.push([x,y]);area+=x*(z/stride|0)-y*(z%stride);a=z
   }while(a!==start)
   if(Math.abs(area)<Math.max(8,n*.001))continue
   pts.push(pts[0])
   const path=reduce(pts,Math.max(.65,Math.max(r-l,b-t)*.0045))
   if(path.length>=3)loops.push({area:Math.abs(area),path})
  }
 }
 if(!loops.length)return null
 const paths=loops.sort((a,b)=>b.area-a.area).slice(0,14).map(({path})=>path.map(([x,y])=>[Math.round((x-l)/(r-l)*1000),Math.round((y-t)/(b-t)*1000)]))
 return {paths,box:[l,t,r-l,b-t]}
}
// Retain the main connected mass and large detached details. Use 8-neighbor connectivity.
export function isolate(src,w,h,onlyLargest=false,retainDetails=false){
 const seen=new Uint8Array(src.length),q=new Int32Array(src.length),groups=[]
 for(let i=0;i<src.length;i++)if(src[i]&&!seen[i]){
  let a=0,b=1;q[0]=i;seen[i]=1
  let near=1
  while(a<b){
   const j=q[a++],x=j%w,y=j/w|0
   near=Math.min(near,((x+.5)/w-.5)**2+((y+.5)/h-.5)**2)
   for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++)
    for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++){
     const k=v*w+u
     if(src[k]&&!seen[k]){seen[k]=1;q[b++]=k}
    }
  }
  if(b>5)groups.push({ids:q.slice(0,b),score:retainDetails?b:b/(1+near*25)})
 }
 const out=new Uint8Array(src.length)
 groups.sort((a,b)=>onlyLargest?b.ids.length-a.ids.length:b.score-a.score)
 for(const group of groups.slice(0,onlyLargest?1:8))if(group.score>=groups[0].score*(retainDetails?.018:.09))for(const i of group.ids)out[i]=1
 return out
}
export function brush(mask,w,h,[x,y],[u,v],radius,fill){
 const steps=Math.max(1,Math.ceil(Math.hypot(x-u,y-v)/Math.max(1,radius*.4)))
 for(let j=0;j<=steps;j++){
  const a=x+(u-x)*j/steps,b=y+(v-y)*j/steps
  for(let i=Math.max(0,Math.floor(b-radius));i<Math.min(h,b+radius);i++)
   for(let k=Math.max(0,Math.floor(a-radius));k<Math.min(w,a+radius);k++)
    if((i-b)**2+(k-a)**2<=radius**2)mask[i*w+k]=fill
 }
}
export function trace(g,shape,x,y,w,h){
 g.beginPath()
 for(const loop of shape.paths){
  for(let i=0;i<loop.length;i++){
   const [a,b]=loop[i]
   g[i?'lineTo':'moveTo'](x+w*a/1000,y+h*b/1000)
  }
  g.closePath()
 }
}
// Project a plate with an estimated depth. Bake bevels and lighting once for each angle.
export function plate(slot,shape,view,color,side,exact=false){
 const angle=view*Math.PI/4,cos=Math.cos(angle),sin=Math.sin(angle)
 const foot=slot[0]==='발'
 let [,x,y,w,h]=slot
 // The normal drawing bounds include room for antennae and toe travel.
 // Fit a measured plate to the socket instead of filling the empty margins.
 const fit={
 '발':[-57-78*sin,-10,114+74*sin,96], '머리':[-81,-28,162,173],
 '가슴':[-111,4,222,196], '허리':[-116,2,232,158],
 '종아리':[-64,-32,128,290], '허벅지':[-51,-15,102,283],
 '아래팔':[-52,-18,104,174], '손':[-43,-9,86,87],
 '백팩':shape.wings?[-158+96*sin,-274,316,326]:[-150+96*sin,-168,300,304]
 }[slot[0]]
 if(fit)[x,y,w,h]=fit
 // A crop selects the artwork only. Socket dimensions are independent
 // of the amount of padding, occlusion and retouching in the source.
 if(exact&&view===2){
  const profileWidth={'어깨':148,'머리':158,'가슴':178,'허리':174,'발':199,'종아리':133,'백팩':332}[slot[0]]||w
  x+=(w-profileWidth)/2;w=profileWidth
 }
 const trunk={'가슴':196,'복부':140,'허리':158}[slot[0]]
 if(trunk&&shape.autoFit)y=slot[0]==='복부'?-trunk/2:0
 const socket=[x,y,w,h]
 const bone={'위팔':145,'아래팔':145,'허벅지':263,'종아리':260}[slot[0]]
 if(shape.autoFit){
  const [ratio,scale]=shape.autoFit
  // Contain the silhouette in its socket. Keep joint anchors fixed even when
  // changing view, and let the underlying armature bridge narrow parts.
  const factor=Math.min(w*(bone?1.24:trunk?1.28:1)/ratio,h)*scale
  const width=ratio*factor
  x+=(w-width)/2
  if(slot[0]==='발'||slot[0]==='머리')y+=h-factor
  else y+=(h-factor)/2
  w=width;h=factor
 }
 const c=document.createElement('canvas'),pad=12
 c.width=w+2*pad;c.height=h+2*pad
 const g=c.getContext('2d')
 const depth=exact?0:w*(foot ? .84 : .63)*sin,wide=exact?w:w*(.12+.88*Math.abs(cos))
 const center=pad+w/2,top=pad+(shape.autoFit?0:3),span=shape.autoFit?h:h-6,back=view>2
 g.lineJoin='round'
 const mirror=(side<0?-1:1)*(back&&!exact?-1:1)
 const face=(offset)=>trace(g,shape,center+offset-mirror*wide/2,top,wide*mirror,span)
 const base=color||shape.color||'#a5b5cc'
 // Sweep each boundary edge into a solid side wall, then light the entire wall once.
 if(depth>0.01){
  face(depth/2);g.fillStyle=base;g.fill('evenodd')
  for(const loop of shape.paths){
   for(let i=0;i<loop.length;i++){
    const [x1,y1]=loop[i],[x2,y2]=loop[(i+1)%loop.length]
    const a=center+mirror*wide*(x1/1000-.5),b=center+mirror*wide*(x2/1000-.5)
    const v=top+y1/1000*span,u=top+y2/1000*span
    g.beginPath();g.moveTo(a-depth/2,v);g.lineTo(b-depth/2,u);g.lineTo(b+depth/2,u);g.lineTo(a+depth/2,v);g.closePath()
    g.strokeStyle=base;g.lineWidth=1;g.stroke();g.fill()
   }
  }
  g.save();g.globalCompositeOperation='source-atop'
  const wall=g.createLinearGradient(pad,0,pad+w,0)
  for(const [stop,col] of [[0,'#031022cc'],[.46,'#0a203651'],[.66,'#0b192c89'],[.95,'#041225dd']])wall.addColorStop(stop,col)
  g.fillStyle=wall;g.fillRect(0,0,c.width,c.height)
  g.fillStyle='#07182d88';g.fillRect(center+depth*.23,top,2,span)
  g.fillRect(center+depth*.23,top+span*.64,depth*.48,3)
  g.restore()
 }
 face(-depth/2)
 g.fillStyle=base;g.strokeStyle='#101c27';g.lineWidth=2;g.stroke();g.fill('evenodd')
 g.save();g.clip('evenodd')
 if(!color&&shape.panels?.length){
  for(const region of shape.panels){
   trace(g,region,center-depth/2-mirror*wide/2,top,wide*mirror,span)
   g.fillStyle=region.color;g.fill('evenodd')
  }
  face(-depth/2)
 }
 const f=g.createLinearGradient(center-depth/2-wide/2,top,center-depth/2+wide/2,top+.18*h)
 for(const [k,v] of [[0,'#07152799'],[.19,'#ffffff20'],[.38,'#ffffff65'],[.42,'#ffffff15'],[.7,'#03142a18'],[1,'#061328a6']])f.addColorStop(k,v)
 g.fillStyle=f;g.fillRect(0,0,c.width,c.height)
 g.lineWidth=6;g.strokeStyle='#f1ffff66';g.stroke()
 if(back){g.fillStyle='#0a172e52';g.fillRect(0,0,c.width,c.height)}
 const cx=center-depth/2
 g.translate(cx,top);g.scale(wide,span)
 if(slot[0]!=='머리'&&!shape.wings&&!shape.autoFit){
  g.fillStyle='#0b1c3399';g.beginPath();g.moveTo(-.6,.72);g.lineTo(-.19,.87);g.lineTo(.6,.63);g.lineTo(.6,1);g.lineTo(-.6,1);g.fill()
  g.fillStyle='#deffffaa';g.fillRect(-.32,.19,.24,.022)
  g.fillStyle='#0a173994';g.fillRect(-.32,.216,.24,.015)
 }
 g.restore()
 if(bone&&shape.autoFit){
  // Cache a tapered inner sleeve between pivots, under the intact photo plate.
  const sleeve=document.createElement('canvas')
  const width=sleeve.width=Math.round(socket[2]*.79*shape.autoFit[1])
  sleeve.height=Math.ceil(bone*1.15)
  const pen=sleeve.getContext('2d')
  pen.scale(1,1.15)
  const shade=pen.createLinearGradient(0,0,width,0)
  for(const [at,tone] of [[0,'#101821'],[.26,base],[.61,base],[1,'#111b23']])shade.addColorStop(at,tone)
  pen.fillStyle=shade;pen.beginPath()
  pen.moveTo(width*.2,0);pen.lineTo(width*.8,0);pen.lineTo(width,bone*.36)
  pen.lineTo(width*.84,bone*.93);pen.lineTo(width*.72,bone)
  pen.lineTo(width*.25,bone);pen.lineTo(0,bone*.48);pen.closePath();pen.fill()
  pen.globalCompositeOperation='source-atop';pen.fillStyle='#07111f55';pen.fillRect(0,0,width,bone)
  // Extend narrow strips from inside the armour towards each hinge.
  // The sleeve underneath covers transparent or heavily occluded edges.
  pen.setTransform(1,0,0,1,0,0);pen.globalCompositeOperation='source-atop'
  const start=y+bone*.075,end=start+h
  if(start>0)pen.drawImage(c,pad,pad+.23*h,w,Math.max(1,.10*h),0,0,width,start+3)
  if(end<sleeve.height)pen.drawImage(c,pad,pad+.68*h,w,Math.max(1,.10*h),0,end-3,width,sleeve.height-end+3)
  pen.fillStyle='#09182538';pen.fillRect(0,0,width,sleeve.height)
  return ctx=>{ctx.drawImage(sleeve,-width/2,-.075*bone);ctx.drawImage(c,x-pad,y-pad)}
 }
 return ctx=>ctx.drawImage(c,x-pad,y-pad)
}
// Locate the leg by following foreground runs from the thigh down, even when
// outstretched arms or backpack fins make the full-body box much wider.
export function legRegions({mask,w,bounds:[x,y,width,height]}){
 const mid=Math.round(x+width/2),track=[]
 let prev=mid-Math.min(height*.105,width*.24)
 for(let j=Math.round(y+height*.53);j<y+height;j++){
  const runs=[]
  for(let i=x;i<mid;){
   if(!mask[j*w+i]){i++;continue}
   const left=i
   while(i<mid&&mask[j*w+i])i++
   if(i-left>=Math.max(2,height*.015))runs.push([left,i])
  }
  const score=([l,r])=>Math.abs((l+r)/2-prev)-.34*(r-l)
  const run=runs.sort((a,b)=>score(a)-score(b))[0]
  if(!run)continue
  const [l,r]=run
  if(Math.abs((l+r)/2-prev)>height*.16)continue
  prev=prev*.76+(l+r)*.12
  track.push([(j-y)/height,l,r])
 }
 const result={}
 for(const [name,start,end] of [['thigh',.515,.683],['shin',.683,.904],['foot',.904,1]]){
  const a=track.filter(([row])=>row>=start&&row<end)
  if(a.length<height*(end-start)*.4)continue
  const p=Math.floor(a.length*.08),left=a.map(row=>row[1]).sort((a,b)=>a-b)[p],right=a.map(row=>row[2]).sort((a,b)=>b-a)[p]
  const lo=Math.max(x,left-height*.009),hi=Math.min(mid,right+height*.009)
  result[name]=[(lo-x)/width,start,(hi-lo)/width,end-start]
 }
 return result
}
