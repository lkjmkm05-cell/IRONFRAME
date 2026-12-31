import test from 'node:test'
import assert from 'node:assert/strict'
import {levels} from '../dist/v2/artic/level.js'

// 가로 n칸짜리 띠. 왼쪽 절반은 사진 0, 오른쪽 절반은 사진 1을 쓴다.
function strip(n,colors){
  const index=[],label=[],uses=Array.from({length:2*n+2},()=>[])
  for(let i=0;i<n;i++)for(const f of [[2*i,2*i+2,2*i+1],[2*i+1,2*i+2,2*i+3]]){
    const l=i<n/2?0:1
    index.push(...f);label.push(l)
    for(const v of f)uses[v].push(l)
  }
  const flat=levels({index,label,uses,sample:(l,v,out)=>colors[l].forEach((c,k)=>{out[k]=c})})
  return (l,v)=>{const i=flat.at(l,v);return colors[l].map((c,k)=>i<0?c:c*Math.exp(flat.gain[3*i+k]))}
}
const n=20

test('같은 흰 장갑의 밝기 단차는 경계에서 없어지고 가운데 밝기로 모인다',()=>{
  const tone=strip(n,[[210,205,200],[150,146,143]])
  const a=tone(0,n),b=tone(1,n)
  a.forEach((x,k)=>assert.ok(Math.abs(x-b[k])<6,a+' ≠ '+b))
  assert.ok(a[0]<210&&a[0]>150)
  // 이웃한 꼭짓점의 배율은 조금씩만 달라 새 무늬를 만들지 않는다.
  for(let v=0;v<n;v+=2)assert.ok(Math.abs(tone(0,v)[0]-tone(0,v+2)[0])<4)
})

test('색이 다른 두 부품의 경계는 건드리지 않는다',()=>{
  const tone=strip(n,[[210,205,200],[20,150,60]])
  assert.deepEqual(tone(0,n),[210,205,200])
  assert.deepEqual(tone(1,n),[20,150,60])
})

test('배율은 정해진 한도를 넘지 않는다',()=>{
  const tone=strip(n,[[230,230,230],[95,95,95]])
  assert.ok(tone(0,n)[0]>=230*Math.exp(-.521))
  assert.ok(tone(1,n)[0]<=95*Math.exp(.521))
})
