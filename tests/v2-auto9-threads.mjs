import test from 'node:test'
import assert from 'node:assert/strict'
import {threads} from '../dist/v2/auto9/threads.js'
import {readFile} from 'node:fs/promises'

test('배포 설정이 여러 코어 사용에 필요한 격리 헤더를 사진 흐름 전체에 보낸다',async()=>{
  const {headers}=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'))
  const all=headers.find(h=>h.source==='/v2/(auto|auto9|artic|play|fit|equipment|back)/(.*)')
  assert.deepEqual(Object.fromEntries(all.headers.map(h=>[h.key,h.value])),{
    'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'
  })
})

test('격리된 페이지가 여는 워커와 화면은 옛 헤더로 저장된 주소를 쓰지 않는다',async()=>{
  for(const [file,count] of [['auto/app.js',5],['artic/review.js',1],['play/fit.js',1],['auto9/isnet.js',1],['back/run.js',1]]){
    const source=await readFile(new URL('../dist/v2/'+file,import.meta.url),'utf8')
    assert.equal(source.match(/(worker\.js\?|\?flow&|'mjs\?)v=2'/g)?.length,count,file)
    assert.doesNotMatch(source,/worker\.js'|\?flow'/,file)
  }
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
test('휴대폰에서 첫 워커가 몇 초 늦게 열려도 여러 코어를 쓴다',async()=>{
  const source=await readFile(new URL('../dist/v2/auto9/threads.js',import.meta.url),'utf8')
  assert.ok(Number(source.match(/limit=(\d+)/)[1])>=10000)
  assert.match(source,/ping\.js\?v=2'/)
  assert.equal(await threads({isolated:true,cores:8,open:()=>new Promise(done=>setTimeout(done,2500,true))}),4)
})
