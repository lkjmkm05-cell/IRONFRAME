import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const root=new URL('../dist/v2/combat/',import.meta.url)
test('the combat core stays free of the browser, the renderer and real time',()=>{
  const files=fs.readdirSync(root).filter(f=>f.endsWith('.js'))
  assert.ok(files.includes('core.js'))
  for(const file of files){
    const code=fs.readFileSync(new URL(file,root),'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm,'')
    assert.doesNotMatch(code,/\b(window|document|navigator|localStorage|fetch|performance|Date|requestAnimationFrame|setTimeout|setInterval|deltaTime)\b|Math\.random/,file)
    for(const [,path] of code.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g))
      assert.match(path,/^\.\/[\w-]+\.js$/,file+' imports '+path)
  }
})
