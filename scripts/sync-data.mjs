// Vercel and GitHub Pages publish only dist, so the site needs its own copy.
import fs from 'node:fs'
const from=new URL('../data/',import.meta.url),to=new URL('../dist/data/',import.meta.url)
fs.mkdirSync(to,{recursive:true})
for(const name of fs.readdirSync(from).filter(f=>f.endsWith('.json'))){
  fs.copyFileSync(new URL(name,from),new URL(name,to))
  console.log('dist/data/'+name)
}
