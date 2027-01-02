import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../dist/'+p,import.meta.url),'utf8')

test('첫 화면은 옛 격납고 없이 내 로봇으로 바로 간다',()=>{
  const html=read('index.html')
  assert.match(html,/location\.replace\('v2\/auto\/'\)/)
  assert.match(html,/<a href="v2\/auto\/">/)
  assert.doesNotMatch(html,/game\.js|style\.css|격납고/)
})

test('내 로봇에서 저장한 로봇이 없어도 대전과 드론전에 들어간다',()=>{
  const html=read('v2/auto/index.html')
  assert.match(html,/href="\.\.\/duel\/"/)
  assert.ok(existsSync(new URL('../dist/v2/duel/index.html',import.meta.url)))
  assert.ok(html.slice(0,html.indexOf('<h1')).includes('data-base'))
  assert.doesNotMatch(html,/href="\.\.\/\.\.\/"/)
})
