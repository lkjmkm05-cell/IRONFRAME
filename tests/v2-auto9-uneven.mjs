import test from 'node:test'
import assert from 'node:assert/strict'
import {camera,orbit} from '../dist/v2/auto9/orbit.js'
import {lens} from '../dist/v2/auto9/lens.js'
import {align,errors} from '../dist/v2/auto9/order.js'
import {guard,loosened} from '../dist/v2/auto9/guard.js'
import {carve} from '../dist/v2/reconstruction/visual-hull.js'

// 팔다리와 날개, 한쪽 어깨의 포를 공으로 늘어놓은 기체. 사진마다 팔다리의 자리가 조금씩 다르다.
const width=192,height=256,focal=lens(width,height,50)
function body(k){
  const sway=(n,a)=>2*a*Math.sin(2.4*k+1.7*n),balls=[[0,.05,0,.1],[0,-.08,0,.08],[0,.2,.02,.05]]
  for(let t=0;t<=1;t+=.1)for(const s of [-1,1]){
    balls.push([s*(.13+.07*t)+sway(s,.02)*t,.13-.28*t,.02+.03*t+sway(s+3,.02)*t,.032])
    balls.push([s*(.06+.05*t)+sway(s+5,.016)*t,-.12-.24*t,.01+sway(s+7,.016)*t,.042])
    balls.push([s*(.08+.1*t),.15+.12*t,-.06-.14*t,.03*(1-.5*t)])
  }
  for(let t=0;t<=1;t+=.2)balls.push([.15,.2+.02*t,.02+.2*t,.025])
  return balls
}
function shoot(sway){
  return Array.from({length:9},(_,i)=>{
    const c=camera([0,0,Math.log(.8),i===8?0:-i*Math.PI/4,i===8?Math.PI/2:.14,0],focal,width,height),mask=new Uint8Array(width*height)
    for(const [x,y,z,r] of body(sway?i:0)){
      const at=(a,t)=>a[0]*x+a[1]*y+a[2]*z+t,d=at(c.Z,c.d),u=at(c.X,c.tx)/d*height*focal+width/2,v=at(c.Y,c.ty)/d*height*focal+height/2,R=r/d*height*focal
      for(let b=Math.max(0,Math.floor(v-R));b<Math.min(height,v+R+1);b++)for(let a=Math.max(0,Math.floor(u-R));a<Math.min(width,u+R+1);a++)if(Math.hypot(a+.5-u,b+.5-v)<R)mask[b*width+a]=1
    }
    return {slot:i+1,width,height,mask,mm:50,focal}
  })
}
const volume=views=>carve(views,{size:72,extent:.68}).reduce((n,v)=>n+(v>0),0)

test('사진마다 팔다리의 자리가 달라도 서로 맞춰 얇은 부분을 살린다',()=>{
  const photos=shoot(true),made=align(photos)
  assert.ok(made.loose,'평소 기준으로 맞았습니다')
  assert.ok(made.loose.before>8&&made.loose.after<4,JSON.stringify(made.loose))
  assert.equal(made.message,undefined)
  assert.equal(made.solved[8],null)
  const {carving,alignment}=guard(made.views,made.solved,.68,null,loosened)
  assert.equal(alignment.excluded,9)
  const bare=orbit(photos,{exclude:8}),before=volume(photos.slice(0,8).map((v,i)=>({...v,...bare[i],confidence:1})))
  assert.ok(volume(carving)>1.05*before,volume(carving)+' / '+before)
})
test('모양이 고른 사진은 밀지 않는다',()=>{
  const photos=shoot(false),made=align(photos)
  assert.equal(made.loose,undefined)
  assert.ok(made.views.every((v,i)=>v.mask===photos[i].mask))
  assert.ok(errors(made.views,made.solved).peak<8)
})
test('모양이 달라도 순서가 뒤섞인 사진은 그대로 만들지 않는다',()=>{
  const photos=shoot(true),mixed=[3,0,5,1,6,2,7,4,8].map(i=>photos[i])
  assert.throws(()=>align(mixed),/순서나 촬영 각도/)
})
