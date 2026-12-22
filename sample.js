// A transparent T-pose fixture for trying the photo workflow without a file.
export function sample(){
 const c=document.createElement('canvas');c.width=720;c.height=740
 const g=c.getContext('2d')
 function box(x,y,w,h,col='#afccd6',r=10){
 g.fillStyle=col;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()
 g.lineWidth=4;g.strokeStyle='#132232';g.stroke()
 }
 const dark='#293b51',gold='#ffad32'
 box(340,110,40,60,dark);box(314,23,92,98,'#eff6fa',20);box(316,55,88,37,dark)
 box(330,64,60,15,'#59ffff')
 box(303,193,114,154,dark);box(269,143,182,110,'#eef4f5',24);box(295,164,130,51,dark)
 box(340,168,40,42,gold);box(297,314,126,64)
 for(let k of [-1,1]){
 g.save();g.translate(360,0);g.scale(k,1)
 box(87,160,238,35,dark);box(74,125,78,94,gold)
 box(147,153,58,48);box(211,141,94,71,'#edf6ff');box(302,151,43,55,dark)
 box(58,347,43,188,dark);box(36,373,87,111)
 box(59,511,55,167,dark);box(53,529,93,126,'#e9f3f5')
 box(69,544,59,36,gold);box(59,651,105,63,dark);box(76,673,84,34)
 g.restore()
 }
 return c
}
