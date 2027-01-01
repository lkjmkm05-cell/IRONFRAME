// Serves dist and, for /data/, the source files so a save is visible at once.
// Listens on this computer only.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.md':'text/plain; charset=utf-8',
  '.wasm':'application/wasm','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.pdf':'application/pdf'}
const names=['ironframe_combat_balance.json','ironframe_runtime_ext.json']

export function createDevServer(root){
  const dist=path.join(root,'dist'),data=path.join(root,'data'),clients=new Set()
  const rules=(JSON.parse(fs.readFileSync(path.join(root,'vercel.json'),'utf8')).headers||[])
    .map(({source,headers})=>({match:new RegExp('^'+source+'$'),headers}))
  function respond(req,res){
    let url
    try{url=decodeURIComponent(req.url.split('?')[0])}catch{return res.writeHead(400).end()}
    if(url==='/__data'){
      res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store'})
      res.write('event: ready\ndata: 1\n\n')
      clients.add(res)
      res.on('close',()=>clients.delete(res))
      return
    }
    const [base,name]=url.startsWith('/data/')?[data,url.slice(6)]:[dist,url.slice(1)]
    let file=path.resolve(base,name)
    if(url.includes('\0')||file!==base&&!file.startsWith(base+path.sep))return res.writeHead(404).end()
    let stat=fs.statSync(file,{throwIfNoEntry:false})
    if(stat?.isDirectory()){
      if(!url.endsWith('/'))return res.writeHead(308,{location:encodeURI(url.replace(/^\/+/,'/'))+'/'}).end()
      file=path.join(file,'index.html')
      stat=fs.statSync(file,{throwIfNoEntry:false})
    }
    if(!stat?.isFile())return res.writeHead(404).end()
    for(const rule of rules)if(rule.match.test(url))for(const {key,value} of rule.headers)res.setHeader(key,value)
    res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream','content-length':stat.size,'cache-control':'no-store'})
    if(req.method==='HEAD')return res.end()
    fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res)
  }
  const server=http.createServer(respond)
  let timer
  // Polling also sees editors that save by replacing the file.
  const changed=()=>{
    clearTimeout(timer)
    timer=setTimeout(()=>{for(const client of clients)client.write('event: change\ndata: 1\n\n')},100)
  }
  for(const name of names)fs.watchFile(path.join(data,name),{interval:150},changed)
  server.on('close',()=>{
    clearTimeout(timer)
    for(const name of names)fs.unwatchFile(path.join(data,name),changed)
  })
  return server
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT)||3000
  createDevServer(fileURLToPath(new URL('..',import.meta.url))).listen(port,'127.0.0.1',
    ()=>console.log('http://127.0.0.1:'+port+'/v2/duel/'))
}
