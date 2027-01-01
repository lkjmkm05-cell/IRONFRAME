import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import {fileURLToPath} from 'node:url'
import {createDevServer} from '../scripts/dev.mjs'

const repo=fileURLToPath(new URL('..',import.meta.url))
test('the dev server serves the source data and announces a save',{timeout:15000},async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ironframe-dev-'))
  fs.cpSync(path.join(repo,'data'),path.join(root,'data'),{recursive:true})
  fs.copyFileSync(path.join(repo,'vercel.json'),path.join(root,'vercel.json'))
  fs.mkdirSync(path.join(root,'dist/v2/play'),{recursive:true})
  fs.writeFileSync(path.join(root,'dist/v2/play/index.html'),'<p>play')
  const server=createDevServer(root)
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  t.after(async()=>{
    server.closeAllConnections()
    await new Promise(done=>server.close(done))
    fs.rmSync(root,{recursive:true,force:true})
  })
  const base='http://127.0.0.1:'+server.address().port
  const page=await fetch(base+'/v2/play/')
  assert.equal(await page.text(),'<p>play')
  assert.match(page.headers.get('content-type'),/text\/html/)
  assert.equal(page.headers.get('cross-origin-embedder-policy'),'require-corp')
  assert.equal((await fetch(base+'/v2/play')).url,base+'/v2/play/')
  assert.equal((await fetch(base+'/missing.js')).status,404)
  for(const escape of ['/..%2fvercel.json','/data/..%2fvercel.json','/%2e%2e/vercel.json','/%zz']){
    const status=await new Promise((done,fail)=>http.get({host:'127.0.0.1',port:server.address().port,path:escape},r=>{r.resume();done(r.statusCode)}).on('error',fail))
    assert.ok([400,404].includes(status),escape+' '+status)
  }
  const file=path.join(root,'data/ironframe_combat_balance.json')
  const events=await fetch(base+'/__data')
  const reader=events.body.getReader(),decoder=new TextDecoder()
  let text=''
  const until=async word=>{while(!text.includes(word))text+=decoder.decode((await reader.read()).value)}
  await until('ready')
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('"boost_dash_speed_mps": 28.0','"boost_dash_speed_mps": 31.5'))
  await until('event: change')
  const data=await (await fetch(base+'/data/ironframe_combat_balance.json')).json()
  assert.equal(data.base_movement.boost_dash_speed_mps,31.5)
  await reader.cancel()
})
