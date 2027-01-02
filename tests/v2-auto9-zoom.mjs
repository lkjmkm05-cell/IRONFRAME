import test from 'node:test'
import assert from 'node:assert/strict'
import {camera} from '../dist/v2/auto9/orbit.js'
import {lens} from '../dist/v2/auto9/lens.js'
import {align,errors} from '../dist/v2/auto9/order.js'
import {angles} from '../dist/v2/auto9/guard.js'

// 몸에서 멀리 뻗은 날개가 있는 기체. 공 여러 개를 늘어놓아 윤곽을 만든다.
const balls=[[0,.05,0,.1],[0,-.08,0,.08],[0,.19,.01,.05],[-.06,-.2,.01,.045],[.06,-.2,.01,.045],[-.06,-.31,.04,.05],[.06,-.31,.04,.05],[-.17,-.02,.06,.035],[.17,0,.04,.035]]
for(let t=0;t<=1;t+=.1){
  for(const side of [-1,1])balls.push([side*(.12+.27*t),.12+.13*t,-.03-.05*t,.045*(1-.7*t)])
  balls.push([.02,.16-.1*t,-.06-.26*t,.03*(1-.6*t)])
}
const width=192,height=256
function shoot(mm,top=Math.PI/2){
  const focal=lens(width,height,mm)
  return Array.from({length:9},(_,i)=>{
    const c=camera([0,0,Math.log(.8),i===8?0:-i*Math.PI/4,i===8?top:.14,0],focal,width,height),mask=new Uint8Array(width*height)
    for(const [x,y,z,r] of balls){
      const at=(a,t)=>a[0]*x+a[1]*y+a[2]*z+t,d=at(c.Z,c.d)
      const u=at(c.X,c.tx)/d*height*focal+width/2,v=at(c.Y,c.ty)/d*height*focal+height/2,R=r/d*height*focal
      for(let b=Math.max(0,Math.floor(v-R));b<Math.min(height,v+R+1);b++)for(let a=Math.max(0,Math.floor(u-R));a<Math.min(width,u+R+1);a++)
        if(Math.hypot(a+.5-u,b+.5-v)<R)mask[b*width+a]=1
    }
    return {slot:i+1,width,height,mask,mm:null,focal:lens(width,height,null)}
  })
}
const peak=({views,solved})=>errors(views,solved).peak

test('렌즈 정보가 없으면 윤곽으로 배율을 찾고 비스듬한 윗면도 받아들인다',()=>{
  const photos=shoot(52,62*Math.PI/180),a=align(photos)
  assert.equal(a.message,undefined)
  assert.ok(Math.abs(a.views[0].mm/52-1)<.15,'추정 '+a.views[0].mm)
  assert.ok(a.views.every(v=>v.guessed&&v.focal===a.views[0].focal))
  assert.ok(peak(a)<5,'오차 '+peak(a))
  assert.ok(angles(a.solved)[8].tilt>20)
  assert.equal(photos[0].mm,null)
})
test('일부 사진에만 렌즈 정보가 있으면 그 값을 함께 쓴다',()=>{
  const photos=shoot(46)
  photos[2].mm=46;photos[2].focal=lens(width,height,46)
  const a=align(photos)
  assert.ok(a.views.every(v=>v.mm===46))
  assert.equal(a.views[2].guessed,undefined)
  assert.ok(peak(a)<5)
})
test('배율을 추정해도 뒤바뀐 두 장은 바로잡는다',()=>{
  const photos=shoot(52),mixed=photos.slice()
  mixed[2]=photos[3];mixed[3]=photos[2]
  const a=align(mixed)
  assert.deepEqual(a.views.map(v=>v.slot),[1,2,3,4,5,6,7,8,9])
  assert.match(a.message,/3번과 4번/)
})
