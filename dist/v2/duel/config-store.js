import {createConfig,files} from '../combat/config.js'

// Keeps the last config that passed every check. A broken save only sets
// error, so the match continues with the values it already had.
export class ConfigStore {
  constructor(read){
    this.read=read
    this.current=null
    this.error=''
    this.request=0
  }
  // Resolves to true when current was replaced.
  async reload(){
    const request=++this.request
    let config,error=''
    try{
      const {balance,ext}=await this.read()
      config=createConfig(balance,ext)
    }catch(e){error=e.message}
    if(request!==this.request)return false
    this.error=error
    if(error)return false
    this.current=config
    return true
  }
}

const base=new URL('../../data/',import.meta.url)
async function download(name){
  const response=await fetch(new URL(name,base),{cache:'no-cache'})
  if(!response.ok)throw Error(name+': 불러오지 못했습니다 ('+response.status+')')
  return response.text()
}
export async function readData(){
  const [balance,ext]=await Promise.all([download(files.balance),download(files.ext)])
  return {balance,ext}
}

// scripts/dev.mjs announces saves. Any other server answers 404, which closes
// the connection for good. Published sites never try.
export function watchData(changed){
  if(!['localhost','127.0.0.1'].includes(location.hostname))return
  const source=new EventSource('/__data')
  source.addEventListener('change',changed)
  let connected=false
  source.addEventListener('ready',()=>{
    // A save may have been missed while the server was restarting.
    if(connected)changed()
    connected=true
  })
}
