import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'

// Screens are not imported by the other tests, so a syntax error in one of
// them would otherwise only show up in the browser.
test('every module of the photo flow parses',()=>{
  const root=new URL('../dist/v2/',import.meta.url)
  const files=['artic','auto','auto9','play','combat','duel'].flatMap(dir=>fs.readdirSync(new URL(dir+'/',root)).filter(f=>f.endsWith('.js')).map(f=>dir+'/'+f))
  assert.ok(files.length>20)
  for(const file of files)
    execFileSync(process.execPath,['--check','--input-type=module'],{input:fs.readFileSync(new URL(file,root)),stdio:['pipe','ignore','pipe']})
})
