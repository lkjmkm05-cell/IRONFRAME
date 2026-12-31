import test from 'node:test'
import assert from 'node:assert/strict'
import {threads} from '../dist/v2/auto9/threads.js'
import {readFile} from 'node:fs/promises'

test('배포 설정이 여러 코어 사용에 필요한 격리 헤더를 모든 경로에 보낸다',async()=>{
  const {headers}=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'))
  const all=headers.find(h=>h.source==='/(.*)')
  assert.deepEqual(Object.fromEntries(all.headers.map(h=>[h.key,h.value])),{
    'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'
  })
})

const yes=async()=>true
test('격리된 페이지에서 확인을 통과하면 네 코어까지 쓴다',async()=>{
  assert.equal(await threads({isolated:true,cores:8,open:yes}),4)
  assert.equal(await threads({isolated:true,cores:3,open:yes}),2)
})
test('격리되지 않았거나 워커를 열지 못하면 코어 하나로 돌아간다',async()=>{
  assert.equal(await threads({isolated:false,cores:8,open:yes}),1)
  assert.equal(await threads({isolated:true,cores:8,open:async()=>false}),1)
  assert.equal(await threads({isolated:true,cores:8,open:async()=>{throw Error('차단')}}),1)
  assert.equal(await threads({isolated:true,cores:8,open:()=>new Promise(()=>{}),limit:20}),1)
})
