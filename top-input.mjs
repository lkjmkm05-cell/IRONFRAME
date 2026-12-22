import assert from 'node:assert/strict'
import {autoBuild} from '../dist/autobuild.js'
const nodes={},node=()=>({children:[],dataset:{},firstChild:{},append(x){this.children.push(x)},setAttribute(){},add(){},showModal(){this.open=true},close(){this.open=false;this.onclose()},getContext:()=>new Proxy({getImageData(){return {width:288,height:200,data:rgba}}},{get:(t,k)=>t[k]||(()=>{})})})
const get=id=>nodes[id]??=node()
globalThis.document={getElementById:get,createElement:node}
globalThis.Option=class {}
globalThis.Image=class {width=288;height=200;async decode(){}}
globalThis.ImageData=class {constructor(data){this.data=data}}
const rgba=new Uint8ClampedArray(288*200*4)
for(let i=0;i<288*200;i++)if(i%288>14&&i%288<274&&i/288>10&&i/288<188&&(i/288<65||Math.abs(i%288-144)<74))rgba.set([60,130,194,255],4*i)
let built
get('scanMode').value='all';get('armorType').value='auto'
autoBuild(()=>null,(views,fit)=>{built={views,fit}})
get('openScan').onclick()
const tabs=get('scanViews').children,run=get('assembleNow')
assert.equal(tabs.length,9)
get('scanInput').files=[new Blob()]
const upload=async i=>{tabs[i].onclick();await get('scanInput').onchange()}
await upload(0);assert(run.disabled)
await upload(8);assert(!run.disabled)
get('dropView').onclick();assert(run.disabled)
await upload(8);run.onclick()
assert(built.fit.plan&&!built.fit.turn,"wide silhouettes should use general segmentation by default")
assert(!built.views[8])
get("openScan").onclick();get("armorType").value="curved"
await upload(0);await upload(8);run.onclick()
assert(built.fit.plan&&built.fit.turn)
assert(!built.views[8])
get('openScan').onclick();assert(run.disabled)
get('scanMode').value='single';get('scanMode').onchange()
assert(tabs[8].hidden)
console.log('Top tab, mandatory photo, removal, full build, reset and part mode passed')
