import assert from 'node:assert/strict'
import {Motion} from '../dist/motion.js'
for(const fps of [25,30,60,90,120]){
 const m=new Motion(),p={preview:true,x:0,z:0}
 const tick=(opt={})=>m.update(p,1/fps,opt)
 tick()
 let holds=0,left=0,right=0
 for(let i=0;i<fps*6;i++){
  const t=i/fps
  const old=m.feet.map(f=>({...f}))
  tick({heading:t<3?0:Math.PI,speed:t<1?4:t<4?7:t<5?0:3.8,back:t>=5})
  let fixed=0
  for(const [j,f] of m.feet.entries()){
   assert(Number.isFinite(f.x+f.z+f.lift))
   if(old[j].u==null&&f.u==null){
    assert.equal(f.x,old[j].x);assert.equal(f.z,old[j].z);holds++;fixed++
   }
   if(f.u!=null)j?right++:left++
  }
  assert(fixed>=1)
 }
 assert(left&&right&&m.vz>0)
 for(const move of ['punch','kick','slash']){
  assert(m.act(move))
  let hits=0
  for(let i=0;i<fps;i++)if(tick()===move)hits++
  assert.equal(hits,1)
 }
 m.jump();let peak=0,landed=false
 for(let i=0;i<fps*2;i++){
  tick({dash:i/fps>.4&&i/fps<.64,speed:i/fps>.4&&i/fps<.64?27:0})
  peak=Math.max(peak,m.y);landed||=m.land>0
 }
 assert(peak>2&&landed&&!m.y)
 assert(m.act('fall'));assert(!m.act('kick'))
 for(let i=0;i<fps*2;i++)tick()
 assert(!m.locked);assert(m.act('break'));assert(!m.act('punch'))
 console.log(fps,holds,left,right,peak)
}
