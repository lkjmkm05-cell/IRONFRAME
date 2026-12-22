// IRIS-02. Joint-local facets traced by hand from the supplied front and profile views.
// Only visible angles allocate sprites. Left/right views reuse the same artwork.
export function irisParts(side,rear) {
 const parts={}, face=1-side*.83
 const D='#101825',W='#f6fbff',S='#acbdd2',B='#647991',M='#283846',E='#007548',L='#25ed9a'
 let g
 function sprite(name,x,y,w,h,paint){
  const c=document.createElement('canvas');c.width=Math.ceil(w*.75);c.height=Math.ceil(h*.75)
  g=c.getContext('2d');g.scale(c.width/w,c.height/h);g.translate(x,y);g.lineJoin='round'
  paint()
  parts[name]=ctx=>ctx.drawImage(c,-x,-y,w,h)
 }
 function poly(color,...a){
  g.beginPath();g.moveTo(a[0],a[1])
  for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1])
  g.closePath();g.fillStyle=color;g.fill();g.strokeStyle='#0b1c2a99';g.lineWidth=1.6;g.stroke()
 }
 function metal(w,...colors){
  const f=g.createLinearGradient(-w,0,w,10)
  colors.forEach((v,i)=>f.addColorStop(i/(colors.length-1),v));return f
 }
 const white=()=>metal(48,B,S,W,'#e0eaf6',B)
 const green=()=>metal(40,'#01281f','#00633b','#16bd77','#036641','#002919')
 const black=()=>metal(45,'#080e16','#384657','#141e2c','#070d14')
 function pair(fn){for(const k of [-1,1]){g.save();g.scale(k,1);fn(k);g.restore()}}
 function ring(x,y,r,color){g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=color;g.fill();g.strokeStyle=D;g.lineWidth=3;g.stroke()}
 sprite('pack',255,350,680,540,()=>{
  const n=side*108
  g.translate(n,0)
  poly(black(),-70,0,58,0,69,119,41,157,-43,157,-69,114)
  for(const k of [-1,1]){
   g.save();g.translate(k*43*face,48+k*10*side);g.rotate((1-side)*k*.29+side*(.55+k*.075));g.scale(1.1,1.32)
   poly(M,-22,-18,-33,-152,-9,-215,21,-132,26,6)
   poly(green(),-23,15,-29,-100,-12,-192,9,-276,19,-270,23,-50,15,10)
   poly('#005636',-29,-101,-13,-156,9,-276,1,-90,-13,-8)
   poly(L,-18,-91,9,-273,-6,-105,-13,-74)
   poly('#003429',2,-69,18,-258,23,-50,15,10)
   g.restore()
  }
  pair(()=>{poly(white(),45,55,47,-82,65,-86,66,61);poly(D,20,95,55,97,62,151,17,146);poly(L,23,125,54,125,54,131,23,131)})
 })
 sprite('head',130,90,260,305,()=>{
  poly(black(),-32,113,32,113,29,208,-29,208)
  poly(white(),-61,63,-44,26,-13,7,25,9,53,37,63,90,46,138,0,154,-46,136)
  if(rear){
   poly(S,-51,75,0,92,52,75,43,119,0,138,-43,119)
   poly(M,-31,108,31,108,22,142,-22,142);poly(L,-15,61,15,61,12,73,-12,73)
  }
  if(!rear){
   g.save();g.translate(-side*54,0);g.scale(Math.max(.28,face),1)
   poly(D,-48,68,0,80,48,68,36,118,0,151,-36,118)
   pair(()=>{
    poly('#76ffce',3,94,38,81,28,98,8,103)
    poly(white(),12,108,39,97,43,126,24,148,7,133)
    poly(green(),0,79,91,-63,83,-31,16,90,0,101)
    poly(L,6,80,90,-62,15,72)
   })
   poly(white(),-22,27,-10,1,11,1,23,27,11,63,0,77,-11,63)
   poly(E,-11,46,0,35,11,46,0,67);poly(S,-14,115,0,100,14,115,0,142)
   g.restore()
  }
  if(side){
   poly(white(),-side*28,54,34,36,63,65,59,115,19,144,-side*30,107)
   ring(14,89,21,M);ring(14,89,13,E)
   poly(W,-28,75,36,54,50,63,-18,83)
  }
 })
 sprite('chest',136,22,272,261,()=>{
  poly(black(),-113,42,-76,3,72,3,113,42,98,144,53,190,38,218,-38,218,-53,190,-98,144)
  g.translate(-side*64,0);g.scale(Math.max(.28,face),1)
  pair(()=>{
   poly(rear?S:green(),0,78,36,27,117,6,94,56,35,96)
   poly(M,27,98,102,68,90,130,42,157,24,146)
   for(let i=0;i<3;i++)poly(D,36,105+i*14,91,86+i*14,88,94+i*14,37,113+i*14)
   poly(B,33,92,103,63,94,73,35,99)
  })
  poly(black(),-38,89,38,89,27,147,0,171,-27,147)
  poly(green(),-28,64,28,64,17,99,-17,99);poly(L,-23,69,22,69,19,76,-19,76)
 })
 sprite('core',77,55,154,185,()=>{
  poly(black(),-63,-42,63,-42,51,107,-51,107)
  poly(green(),-36,-12,36,-12,36,93,0,115,-36,93)
  ring(-35*side,34,24,E);ring(-35*side,34,17,'#10a86e')
 })
 sprite('belt',144,25,288,244,()=>{
  poly(black(),-115,24,-51,-13,51,-13,115,24,95,113,0,132,-95,113)
  pair(()=>{poly(white(),36,13,109,22,130,79,64,117,23,89);poly(S,58,84,128,61,130,79,64,117)})
  g.translate(-side*81,0)
  poly(white(),-49,10,49,10,19,rear?121:203,-17,rear?121:203)
  poly(green(),-37,1,37,1,0,79);poly(L,-26,9,24,9,0,19)
 })
 sprite('blade',32,106,64,555,()=>{
  poly(white(),-10,-102,11,-102,10,0,-10,0)
  poly(S,-25,0,25,0,22,84,-22,84)
  poly(white(),-18,80,19,80,17,367,8,412,-10,440,-16,228)
  poly(B,6,86,19,80,17,367,8,412,-10,440,5,354)
  poly(E,-19,18,19,18,19,36,-19,36)
 })
 sprite('cap',78,81,156,180,()=>{
  poly(white(),-66,-34,26,-75,72,19,27,84,-59,49)
  poly(W,-66,-34,26,-75,49,-51,-49,-11)
  poly(S,-49,-11,49,-51,64,13,-27,49)
  poly(B,-27,49,64,13,27,84,-59,49)
  poly('#eef7ff',-35,53,44,21,39,30,-31,58)
 })
 sprite('upper',48,32,96,206,()=>{
  poly(black(),-33,-18,33,-18,30,149,-30,149)
  poly(green(),-26,70,26,70,21,130,-21,130)
  ring(0,139,24,M);ring(0,139,13,D)
 })
 sprite('lower',55,33,110,207,()=>{
  poly(black(),-42,-13,42,-13,49,128,29,153,-29,153,-49,128)
  poly(green(),-37,-11,37,-11,47,114,0,140,-47,114)
  poly('#005439',-34,40,32,40,36,86,-38,86)
  poly(L,-32,39,31,39,31,44,-32,44)
  poly(S,37,-11,49,0,52,111,43,126)
  ring(0,109,9,M)
 })
 sprite('fist',50,21,100,116,()=>{
  poly(black(),-26,-16,27,-16,41,12,38,64,6,88,-35,69,-44,18)
  for(let j=0;j<3;j++)poly(M,-35,14+17*j,11,16+17*j,11,29+17*j,-33,27+17*j)
  poly(white(),15,2,36,6,40,61,16,62)
 })
 sprite('thigh',57,42,114,340,()=>{
  poly(black(),-42,-32,42,-32,38,272,-38,272)
  poly(white(),-53,14,48,14,50,113,36,222,-36,222,-53,110)
  poly(S,-47,55,47,55,43,80,-45,80)
  poly(B,-34,191,34,191,37,229,-37,229)
  ring(0,252,34,M)
 })
 sprite('shin',78,50,156,339,()=>{
  poly(white(),-38,-20,34,-22,67,85,52,137,30,184,34,245,-32,245,-46,149,-68,94)
  poly(green(),-32,104,33,104,29,257,-28,257)
  g.translate(-side*26,0)
  if(!rear){
   poly(white(),-36,-38,33,-38,47,53,24,142,0,161,-25,142,-47,53)
   poly(W,-27,-34,0,-38,-5,99,-24,128,-38,49)
   poly(S,6,153,35,45,27,-31,47,53,24,142)
  }else{poly(M,-34,-30,34,-30,29,86,0,120,-29,86);ring(0,53,22,E)}
  poly(white(),-48,207,-28,197,-27,244,25,244,27,197,47,207,44,253,0,278,-44,253)
 })
 sprite('foot',151,37,216,130,()=>{
  const toe=50+94*side
  poly(black(),-toe,54,-39,6,43,2,56,44,49,79,-toe,83)
  poly(green(),-toe+6,45,-30,-8,22,-6,35,26,-toe+31,63)
  poly(white(),-46,0,-29,-20,38,-20,45,7,5,28,-44,17)
  poly(D,-toe,49,-toe+30,56,-toe+37,81,-toe,83)
 })
 return parts
}
