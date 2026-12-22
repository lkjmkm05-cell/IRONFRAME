// RED-01. Local artwork is defined relative to each part's joint.
// Paint once per viewing angle, then reuse the transparent layers.
export const enamel=['#6c0715','#bd0b20','#fa3945','#e51625','#bf0719','#900416','#ff4d51']
const graphite=['#0a0b11','#23252f','#434653','#1d1d26','#0d0d15','#383843']
const rim='#610817',steel='#858691'
function paint(g,colors,side,rear,mirror){
 const grad=(a,b,stops,y=0)=>{let f=g.createLinearGradient(a,0,b,y);stops.forEach((s,j)=>f.addColorStop(j/(stops.length-1),s));return f}
 const red=(w=40)=>grad(-w,w,colors),black=(w=35)=>grad(-w,w,graphite)
 const lacquer=grad(0,0,['#ff5660','#e41125','#c5081c','#a50617'],155)
 const path=(d,color,edge=rim,t=2)=>{
 let p=new Path2D(d);if(color){g.fillStyle=color;g.fill(p)}
 if(edge){g.strokeStyle=edge;g.lineWidth=t;g.stroke(p)}}
 const seam=d=>{g.save();g.translate(0,2);path(d,null,'#ff95936b',2);g.restore();path(d,null,'#500416',1.8)}
 const box=(x,y,w,h,r,fill,stroke='#100e17')=>{g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=1.7;g.stroke()}}
 const disc=(x,y,r,c,edge='#1e0a11')=>{g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=c;g.fill();g.strokeStyle=edge;g.lineWidth=1.6;g.stroke()}
 function bolt(x,y,r=6){disc(x,y,r+1,'#770d18','#ff7779');disc(x,y,r*.78,steel);disc(x,y,r*.47,'#191721');path('M'+(x-r*.46)+' '+(y+r*.46)+'l'+r+' -'+r,null,'#15131c',2)}
 function mark(x,y,w=21){g.fillStyle='#fff3e5ce';g.fillRect(x-w/2,y,w,2);g.fillRect(x-w*.31,y+4,w*.62,1.5)}
 function vent(x,y,w,h){box(x,y,w,h,3,'#11121b');for(let i=3;i<h-2;i+=5)box(x+2,y+i,w-4,2,0,'#535462',null)}
 function local(x,y,sx,sy,fn){g.save();g.translate(x,y);g.scale(sx,sy);fn();g.restore()}
 function head(){
 box(-20,142,40,57,10,black(20));box(-26,133,52,36,6,red(25),rim)
 // Common dome and recessed rear hinge, with the rear panel on the trailing side.
 const width=55+side*11
 local(0,0,width/66,1,()=>{
 path('M-66 66Q-65 0 0 0Q66 0 66 66L61 89L48 102H-48L-61 89Z',red(66))
 path('M-61 51Q-49 3 0 3Q39 4 57 37Q8 14 -22 48Z','#ffadad40',null)
 })
 if(rear||side){
 if(rear&&side)path("M-48 79L31 66 26 129 -8 146 -35 132Z",red(54))
 local(rear?side*37:44,0,rear?1-side*.34:side===1?.46:.31,1,()=>{
 box(-39,80,78,54,13,black());box(-32,125,64,34,6,red(),rim)
 seam('M-34 103H34 M-23 87V116 M23 87V116')
 bolt(0,141,5)
 })
 }
 if(side===1){
 path('M-66 63L14 59 62 64 60 83 23 89 -11 144 -44 151 -52 143Z',red(66))
  path('M-65 59 Q-46 7 -7 4 Q31 3 53 28 Q5 9 -19 42Z','#ff919450',null)
 seam('M-49 136L-27 123 -26 107 12 85 M-63 63L1 59 65 67 M-16 1L1 24')
 }else local((rear?1:-1)*side*36,0,1-side*.32,1,()=>{
 if(rear){
 seam('M-49 45L-26 45 -21 14 M49 45L26 45 21 14 M-25 46L-25 78 25 78 25 46')
 bolt(-18,52,4);bolt(18,52,4);mark(0,22)
 }else{
 path('M-49 58 L-47 31 -26 5 26 5 47 31 49 58 48 102 41 128 26 145 -26 145 -41 128 -48 102Z',red(52))
 path('M-47 54 L-44 29 -26 6 26 6 44 29 47 54Z',grad(0,0,['#ff6469','#cc0b18','#ff3c42','#bc0715'],56),null)
 seam('M-26 7L-24 39 -17 50 M26 7L24 39 17 50 M-44 109L-28 128 -17 128 -14 122 14 122 17 128 28 128 44 109')
 bolt(-37,48,3);bolt(37,48,3);mark(0,10,25)
 path('M-47 61L47 61 43 70 0 83 -43 70Z','#1c1421')
 }})
 if(side){
 local(side===1?14:rear?-32:43,61,side===1?1:.62,1,()=>{
 disc(0,0,27,red(28),rim);disc(0,0,21,'#830d1d');disc(0,0,16,red(16),rim);path('M-8 9L8 -9',null,'#49262d',7);bolt(-18,42);bolt(12,-32,4)})
 }
 if(!rear||side===1){
 g.save();g.shadowColor='#fff4db';g.shadowBlur=13
 path(side===1?'M-66 65L-34 63 -36 68 -65 74Z':side?'M-57 63L9 61 6 67 -31 77 -55 69Z':'M-42 64L42 64 39 68 0 78 -39 68Z','#fffefa',null);g.restore()
 }
 }
 function chest(){
 box(-43,116,86,85,17,black())
 path('M-81 77L-56 10Q-54 0 -45 0H44Q55 0 58 11L81 77V151L69 166H34L19 137H-19L-34 166H-69L-81 151Z',red(81))
 if(side) {box(rear?-86:37,15,49,119,12,red(62),rim);vent(rear?-81:59,39,22,64)}
 if(side===1){seam('M-77 78H38M-47 28V140');bolt(-60,111);return}
 local((rear?1:-1)*side*31,0,1-.37*side,1,()=>{
 path('M-54 6H54L59 37 73 81H-73L-59 37Z',lacquer)
 seam('M-72 81H72 M-55 32L-35 38H35L55 32 M-73 137L-45 137 -21 115H21L45 137H73')
 path('M-55 37L-39 44 39 44 55 37 48 49H-48Z','#ff98964a',null)
 for(let k of [-1,1]){
 bolt(36*k,18,7);bolt(64*k,101);bolt(61*k,148,5)
 if(rear){box(k*37-14,29,28,68,5,red(58),rim);vent(k*37-12,77,24,18)}
 else{path('M'+k*52+' 42l'+(-k*10)+' 12',null,rim,4);box(26*k-2,82,4,9,1,rim,null)}
 }
 if(!rear){mark(0,53,35);path('M-10 61H10L0 67Z','#fff2de',null)}
 })
 }
 function core(){
 box(-29,-24,58,109,9,black())
 path('M-57 6L-38 -4H38L57 6 54 36 31 61 26 90H-26L-31 61 -54 36Z',red(56))
 bolt(-44,16,4);bolt(44,16,4)
 local((rear?1:-1)*side*32,0,1-.44*side,1,()=>{
 box(-27,-34,54,112,22,red(29),rim);seam('M-26 5H26 M-17 68H17')
 if(!rear&&side!==1){g.save();if(mirror)g.scale(-1,1);g.fillStyle='#ffebd9';g.textAlign='center';g.font='bold 26px Arial';g.fillText('01',0,35);g.restore()}
 mark(0,52);vent(-15,64,30,9)})
 }
 function belt(){
 box(-77,55,154,71,21,black(70))
 path('M-81 43L-64 0H-52L-28 31H28L52 0H64L81 43 63 49 44 76H-44L-63 49Z',red(81))
 for(let s of [-1,1])local(s*53,31,s,1,()=>path('M-11 4L0 -12 6 4Z','#8e091a'))
 if(side!==1)local((rear?1:-1)*side*36,0,1-.36*side,1,()=>{
 path('M-30 42H30L21 75 17 164H-17L-21 75Z',red(30));seam('M-23 71H23');mark(0,83);vent(-15,53,30,9)})
 }
 function upper(){
 box(-28,-22,56,198,22,black(27))
 path('M-32 15Q-30 -27 0 -35Q32 -30 35 7V119L15 137H-21L-34 121Z',red(35))
 box(-26,-24,52,61,9,black(28));mark(0,26,29)
 box(-22,51,44,53,4,black(28));mark(0,112,24)
 if(side){local(32-side*32,0,.25+side*.75,1,()=>{
 path('M-30 38V-20L-18 -38H18L30 -22V38Z',red(32));bolt(0,-11,15);mark(0,19)
 box(-22,45,44,75,6,red(24),rim);vent(-15,49,30,34)})}
 seam('M-32 42H33')
 }
 function lower(){
 box(-22,-26,44,177,11,black(22))
 path('M-38 9L-27 -4H28L37 10 30 112H-30Z',red(39))
 if(!rear&&side!==1){box(-15,0,30,83,4,black(18));box(-12,32,24,24,2,'#484955')}
 else{seam('M-21 11H21V52H-21Z');vent(-7,66,14,29)}
 bolt(23,90,6);box(-33,123,66,22,4,red(34),rim);mark(0,130)
 }
 function fist(){
 disc(0,0,29,black(28));path('M-35 11L-16 -4 20 0 38 19 37 66 18 89H-24L-38 71Z',black(38),'#090b10')
 for(let i=0;i<4;i++)box(-33+i*16,49,15,34,5,black(34))
 box(-40,20,24,41,6,black());seam('M-24 18H19L27 32')
 }
 function thigh(){
 box(-26,0,52,265,20,black(27))
 path('M-39 48V-8Q-36 -50 0 -50Q37 -48 39 -8L42 48 34 233 20 247H-20L-34 233Z',red(42))
 seam('M-40 44H40 M-18 45V79L-12 84H12L18 79V45')
 if(!rear){box(-14,32,28,24,3,black());mark(0,24)}
 else box(-20,158,40,86,8,black(25))
 if(side){bolt(4,-9,17);seam('M-24 51V137L-8 155 18 137V52');bolt(-4,132,10)}
 bolt(24,221,5)
 }
 function shin(){
 box(-22,-22,44,266,14,black(22))
 path('M-39 51L-30 15H30L39 49 44 134 32 155 21 148 16 212H-16L-21 148 -32 155 -44 134Z',red(44))
 if(!rear){
 box(-20,-22,40,65,10,red(22),rim);box(-11,-4,22,16,2,'#55525c');vent(-13,43,26,25)
 path('M-8 76H8L0 85Z',null,'#ffe7cc',2)
 }else{box(-20,0,40,67,7,black(22));vent(-9,90,18,34)}
 if(side){seam('M9 31L29 127 12 145 1 136');bolt(23,118,7)}
 box(-32,201,64,26,4,red(32),rim);mark(0,211)
 }
 function foot(){
 disc(0,0,34,black())
 const toe=35+side*85
 box(-toe,49,toe+46,34,8,'#790715',rim)
 path('M-32 5H23L44 39V66H-'+toe+'V44L-37 31Z',red(52))
 box(-toe,44,63,33,7,grad(0,0,['#ff4852','#b6061b'],78),rim)
 seam('M-'+(toe-8)+' 52h40');bolt(22,51,5);mark(-toe+29,62,24)
 }
 return {head,chest,core,belt,upper,lower,fist,thigh,shin,foot}
}
export function buildParts(side,rear,mirror,colors=enamel){
 const result={}
 for(const [name,x,y,w,h] of [['head',90,18,180,225],['chest',95,10,190,221],['core',64,38,128,140],['belt',90,6,180,178],['upper',70,44,140,230],['lower',45,32,90,190],['fist',46,34,92,131],['thigh',50,55,100,335],['shin',50,34,100,290],['foot',125,40,180,133]]){
 const c=document.createElement('canvas');c.width=w*1.5;c.height=Math.ceil(h*1.5)
 const g=c.getContext('2d');g.scale(1.5,1.5);g.translate(x,y);g.lineJoin='round'
 paint(g,colors,side,rear,mirror)[name]()
 result[name]=ctx=>ctx.drawImage(c,-x,-y,w,h)
 }
 return result
}
