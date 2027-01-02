import test from 'node:test'
import assert from 'node:assert/strict'
import {bodyAngles,rearAngles} from '../dist/v2/auto/angles.js'
import {slots,rearSlots} from '../dist/v2/auto/session.js'

const points=(html,kind)=>[...html.matchAll(new RegExp(`<path class="${kind}[^"]*" d="M([^"]+)z"`,'g'))].flatMap(m=>m[1].split('L').map(p=>p.split(' ').map(Number)))
const middle=(html,kind)=>{const x=points(html,kind).map(p=>p[0]);return x.reduce((a,v)=>a+v,0)/x.length}
const eye=html=>['cx','cy'].map(k=>Number(html.match(/class="eye"[^>]*/)[0].match(new RegExp(k+'="([^"]+)'))[1]))

test('사진 칸마다 그림이 하나씩 있고 칸 밖으로 나가지 않는다',()=>{
  assert.equal(bodyAngles.length,slots.length);assert.equal(rearAngles.length,rearSlots.length)
  for(const html of bodyAngles){assert.ok(!/NaN|undefined/.test(html));for(const [x,y] of points(html,'(?:part|dark|face)'))assert.ok(x>0&&x<96&&y>0&&y<112,x+' '+y)}
})
test('로봇의 앞은 앞쪽 사진에서만 보이고 안내한 쪽을 향한다',()=>{
  const faces=bodyAngles.map(h=>points(h,'face').length>0)
  for(const i of [0,1,7,8])assert.ok(faces[i],slots[i])
  for(const i of [3,4,5])assert.ok(!faces[i],slots[i])
  // 2번과 3번 사진에서는 기체가 화면 오른쪽을, 7번과 8번에서는 왼쪽을 향한다.
  for(const i of [1,2])assert.ok(middle(bodyAngles[i],'face')>50,slots[i])
  for(const i of [6,7])assert.ok(middle(bodyAngles[i],'face')<46,slots[i])
  for(const html of rearAngles)assert.equal(points(html,'face').length,0)
})
test('카메라 자리는 로봇의 오른쪽으로 한 바퀴 돈다',()=>{
  const near=(h,x,y)=>{const e=eye(h);assert.ok(Math.hypot(e[0]-x,e[1]-y)<.1,e.join())}
  near(bodyAngles[0],80,26);near(bodyAngles[2],70,16);near(bodyAngles[4],80,6);near(bodyAngles[6],90,16)
  assert.ok(eye(rearAngles[1])[0]<80&&eye(rearAngles[2])[0]>80)
})
