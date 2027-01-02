import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {camera} from '../dist/v2/auto9/orbit.js'
import {align,decisive,reorder} from '../dist/v2/auto9/order.js'
import {guard} from '../dist/v2/auto9/guard.js'
import {inspections,originals} from '../dist/v2/auto/session.js'
import {inspectSet,exclusions,foregroundIssue,particle,caution,problem} from '../dist/v2/auto/checks.js'
import {metrics} from '../dist/v2/auto/quality.js'

const photos=Array.from({length:9},(_,i)=>({
  width:32,height:32,focal:1,mask:new Uint8Array(1024).fill(1,i+1,800),file:{name:i+1+'.png'}
}))
// 가상 정렬기에서 첫 전경 화소의 위치가 원래 촬영 각도를 나타낸다. 실제 정렬기 평가는 따로 실행한다.
function solve(views,{exclude}){
  return views.map((v,i)=>{
    if(i===exclude)return null
    const params=[0,0,Math.log(.6),i===8?0:-i*Math.PI/4,i===8?Math.PI/2:.15,0]
    const {matrix,eye}=camera(params,1,32,32)
    return {params,matrix,eye,error:v.mask.indexOf(1)===i+1?0:1,confidence:1}
  })
}

test('정상 순서는 한 번만 정렬하며 애매한 차이로는 고치지 않는다',()=>{
  let calls=0
  const a=align(photos,-1,null,(...args)=>{calls++;return solve(...args)})
  assert.equal(calls,1)
  assert.equal(a.views,photos)
  assert.equal(decisive([{score:10,message:'교환'},{score:12}]),false)
  assert.equal(decisive([{score:90,message:'교환'},{score:94}]),false)
  const indistinct=photos.map(v=>({...v,mask:photos[0].mask}))
  assert.throws(()=>align(indistinct,-1,null,solve),e=>e.issues.length===8&&/순서/.test(e.message))
})
test('역순, 이웃과 떨어진 두 장, 정면과 윗면, 한 칸과 여러 칸 밀림을 교정해 사진·마스크·원본을 묶는다',()=>{
  for(const seq of ['187654329','124356789','523416789','923456781','234567819','456781239','567812349']){
    const inputs=Array.from(seq,n=>photos[n-1])
    const a=align(inputs,-1,null,solve)
    assert.deepEqual(a.views,photos)
    assert.match(a.message,/번/)
    const files=reorder(inputs.map(p=>p.file),a.order)
    const images=a.views.map((v,i)=>({...v,slot:i+1})).filter(v=>v.slot!==5)
    for(const v of originals(files,images))assert.equal(v.file.name,v.mask.indexOf(1)+'.png')
  }
})
test('1·5·9번 한 칸 제외 시 원래 각도를 유지하고 두 장이 불량이면 모두 알린다',()=>{
  for(const slot of [1,5,9]){
    const input=photos.slice()
    input[slot-1]=null
    const bad=exclusions(inspectSet(input))
    assert.equal(bad.slot,slot)
    const {views,solved}=align(input,bad.slot-1,null,solve)
    const {alignment,carving}=guard(views,solved,.68)
    assert.equal(alignment.excluded,slot)
    assert.equal(carving.length,8)
    assert.deepEqual(carving.map(v=>v.file.name),input.filter(Boolean).map(v=>v.file.name))
  }
  assert.throws(()=>exclusions(inspectSet([null,...photos.slice(1,8),{}])),/1번.*9번/)
})
test('실제로 찍은 정상 사진의 선명도에는 경고하지 않고 흔들린 사진만 알린다',()=>{
  const shot=x=>({width:768,height:1024,light:110,contrast:900,x,y:.2})
  const flagged=v=>inspectSet(Array.from({length:9},()=>shot(v))).filter(i=>i.code==='blur').length
  assert.equal(flagged(.115),0)
  assert.equal(flagged(.097),9)
})
test('정상 여백과 실제 잘림, 작은 전경과 인식 실패를 구별한다',()=>{
  const v={width:100,height:100,mask:new Uint8Array(10000)}
  assert.equal(foregroundIssue(v,1).code,'absent')
  for(let y=40;y<60;y++)v.mask.fill(1,y*100+40,y*100+60)
  assert.equal(foregroundIssue(v,2).code,'small')
  for(let y=1;y<60;y++)v.mask.fill(1,y*100+40,y*100+60)
  assert.equal(foregroundIssue(v,3),undefined)
  // 얇은 끝만 닿으면 알리기만 하고 사진은 그대로 쓴다.
  v.mask[40]=1
  const tip=foregroundIssue(v,4)
  assert.equal(tip.code,'grazed')
  assert.equal(exclusions([tip]),undefined)
  v.mask.fill(1,40,46)
  assert.equal(foregroundIssue(v,4).code,'clipped')
})
test('밝기와 흔들림은 경고만 하고 중복과 소수 화면 비율은 해당 번호를 짚는다',()=>{
  const first={...photos[0],hash:'a'},rows=[first,...photos.slice(1)]
  rows[2]={...rows[2],...metrics(new Uint8Array(4096),32,32)}
  rows[3]={...rows[3],light:240}
  rows[7]={...rows[7],x:.06,y:.2}
  const warnings=inspectSet(rows)
  assert.deepEqual(warnings.map(v=>v.code),['dark','bright','blur'])
  assert.equal(exclusions(warnings),undefined)
  rows[4]=first
  assert.match(exclusions(inspectSet(rows)).message,/5번.*1번/)
  rows[0]={...first,height:40}
  assert.throws(()=>exclusions(inspectSet(rows)),/1번.*비율.*5번/)
})
test('사진을 바꾸거나 비우면 이전 결과는 무시하고 순서 변경은 원래 요청을 따른다',()=>{
  const queue=inspections()
  const [a,b]=queue.set(photos)
  const current=queue.set([photos[1],photos[2]])
  assert.equal(queue.accept({id:a.id,info:{error:true}}),false)
  assert.equal(queue.accept({id:b.id,info:photos[1]}),true)
  assert.equal(current[0].info,photos[1])
  queue.set([])
  assert.equal(queue.accept({id:current[1].id,info:{}}),false)
})
test('복원 실패 후 기본 전투에서 돌아와 같은 사진으로 재시도한다',async t=>{
  // 실제 app.js의 버튼과 같은 출처 메시지 처리기를 실행한다.
  const nodes={},listeners=[],workers=[],sent=[]
  const frame={focus(){},postMessage(message){sent.push(message)}}
  const element=()=>({
    dataset:{},children:[],contentWindow:frame,
    append(child){this.children.push(child)},replaceChildren(...list){this.children=list},
    classList:{toggle(){}},add(){},remove(){},setAttribute(){},removeAttribute(){}
  })
  const get=id=>nodes[id]??=element()
  const document={body:element(),getElementById:get,createElement:element,querySelectorAll:()=>[get('base')],addEventListener(){}}
  const window={addEventListener(type,fn){if(type==='message')listeners.push(fn)}}
  class Worker{
    constructor(url){this.url=url;workers.push(this)}
    terminate(){}
    postMessage(data){
      this.data=data
      if(this.url.pathname.endsWith('/inspect.js'))
        queueMicrotask(()=>this.onmessage({data:{id:data.id,info:{width:32,height:32}}}))
    }
  }
  const globals={window,document,Worker,location:{origin:'http://localhost',search:''},Option:class{},scrollTo(){}}
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
  }
  await import('../dist/v2/auto/app.js')
  const files=photos.map(v=>v.file)
  get('batch').onchange({target:{files}})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(get('start').disabled,false)
  get('start').onclick()
  workers.at(-1).onmessage({data:{error:'시험 실패'}})
  assert.equal(get('failed').hidden,false)
  get('base').onclick()
  assert.equal(document.body.dataset.step,'battle')
  const receive=flow=>listeners.forEach(fn=>fn({source:frame,origin:location.origin,data:{flow}}))
  receive('ready')
  assert.equal(sent[0].data.base,true)
  receive('back')
  assert.equal(document.body.dataset.step,'restore')
  assert.equal(get('reason').textContent,'시험 실패')
  get('fix').onclick()
  assert.equal(document.body.dataset.step,'photos')
  get('start').onclick()
  assert.deepEqual(workers.at(-1).data.files,files)
  assert.ok(workers.every(worker=>worker.url.search==='?v=2'))
  assert.match(readFileSync(new URL('../dist/v2/auto/index.html',import.meta.url),'utf8'),/id="failed"[^]*?data-base/)
})
test('안내 번호와 한글 받침, 숫자 독음',()=>{
  assert.match(problem(3,'blur').message,/3번 사진이 .*다시 찍/)
  assert.match(caution(9),/9번을 .*8장/)
  for(const [word,expected] of [['사진','은이을'],['기체','는가를'],['3','은이을'],['2','는가를']]){
    assert.equal(['은는','이가','을를'].map(pair=>particle(word,pair).at(-1)).join(''),expected)
  }
})
