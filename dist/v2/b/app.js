import { sheet } from './mat.js'
import { slots } from './session.js'
import { stroke } from '../../recovery.js'
import { showEditor, showFrames } from './view.js'

const $=id=>document.getElementById(id)
const photos=Array(17).fill(null), canvas=$('editor')
let selected=0, layer='tags', painting=0, drag, locked=false
let cameras, frames, fit=true, view=0, worker
const current=()=>photos[selected]
const percent=n=>(n*100).toFixed(2)+'%'
const needed=()=>photos.filter(p=>!p).length
const select=(button,on)=>button.setAttribute('aria-pressed',on?'true':'false')

$('mat').innerHTML=sheet()
for (const [i,s] of slots.entries()) {
  const button=document.createElement('button')
  button.textContent=s.no; button.title=s.label
  button.onclick=()=>choose(i)
  $('strip').append(button)
  $('angle').add(new Option(s.label,i))
}
for (let i=0;i<16;i++) {
  $('angle').add(new Option('입력 외 · '+(i<8?'낮은 각도 ':'위 대각선 ')+(22.5+i%8*45)+'°',17+i))
}

// Only one request at a time. Never transfer away the editable source arrays.
function call(data) {
  return new Promise((resolve,reject)=>{
    worker??=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>{
      if (data.progress) { $('progress').textContent=data.progress; return }
      if (data.error) reject(Object.assign(new Error(data.error),{index:data.index}))
      else resolve(data.result)
    }
    worker.onerror=()=>{
      worker.terminate(); worker=null
      $('results').hidden=true; frames=null
      reject(new Error('작업 스레드가 중단됐습니다. 최신 Chrome에서 열고 다른 탭을 닫은 뒤 다시 시도하세요.'))
    }
    worker.postMessage(data)
  })
}
function ready() {
  $('progress').textContent=needed()?'사진 '+needed()+'장이 더 필요합니다.':'원본과 누끼를 확인한 뒤 비교하세요.'
}
async function run(fn) {
  if (locked) return
  locked=true
  $('error').hidden=true
  document.querySelector('main').inert=true
  try { await fn() }
  catch(e) {
    if (e.index>=0 && e.index<17) choose(e.index)
    $('error').textContent=e.message; $('error').hidden=false
    $('progress').textContent='중단됨 · 원인을 확인하고 다시 시도하세요.'
  } finally {
    locked=false; document.querySelector('main').inert=false
    refresh()
  }
}
function invalidate() {
  if (frames) worker?.postMessage({op:'clear'})
  frames=null; $('results').hidden=true; ready()
}
function metrics(p,i) {
  const c=cameras?.[i]||p.alignment.camera
  const reason=cameras?.[i]?'':p.alignment.error||p.alignment.issue
  const pose=[p.tags.length+'개']
  if (c) {
    pose.push((cameras?'공동':'단일 추정')+' RMS '+c.rms.toFixed(2)+'px')
    if (i!==8) pose.push('방위 '+(Math.round(c.yaw)%360)+'°')
    pose.push('높이 각도 '+Math.round(c.elevation)+'°')
  }
  const d=p.check
  return [
    {value:pose.join(' · '),notes:reason?[reason]:c?.warnings||[]},
    {value:percent(d.fraction)+' · '+d.components+'조각',notes:d.maskWarnings},
    {value:percent(d.highlightFraction)+' · '+d.highlightCount+'px',notes:d.reflectionWarnings}
  ]
}
function write(el,{value,notes}) {
  el.textContent=[value,...notes].join(' / ')
  el.classList.toggle('warn',!!notes.length)
}

function refresh() {
  $('count').textContent=(17-needed())+' / 17'
  $('build').disabled=!!needed()
  $('report').hidden=needed()===17
  $('rows').replaceChildren()
  for (const [i,p] of photos.entries()) {
    const b=$('strip').children[i]
    select(b,i===selected)
    if (!p) continue
    const report=metrics(p,i)
    b.className=report.some(r=>r.notes.length)?'warn':'loaded'
    const tr=$('rows').insertRow(), link=document.createElement('button')
    link.textContent=slots[i].label
    link.onclick=()=>{choose(i); $('name').scrollIntoView({block:'start'})}
    tr.insertCell().append(link)
    for (const metric of report) write(tr.insertCell(),metric)
  }
  const p=current(), slot=slots[selected]
  $('name').textContent=slot.label+(p?'  /  '+p.name:'')
  $('one').textContent=p?'이 사진 교체':'이 칸에 사진 넣기'
  canvas.hidden=!p; $('empty').hidden=!!p
  $('edit').disabled=!p
  $('undo').disabled=!p?.history.length
  $('clean').disabled=!(cameras?.[selected]||p?.alignment.camera)
  $('many').disabled=!needed()
  if (p) {
    const info=metrics(p,selected)
    for (const [i,id] of ['pose','cut','reflection'].entries()) write($(id),info[i])
  } else {
    $('empty').firstElementChild.textContent=slot.top?'90°':slot.yaw+'°'
    $('empty').lastChild.textContent=slot.top?'기체 바로 위에서 수직으로 촬영하세요.':
      '매트 기준 '+(slot.high?'약 45° 위 대각선':'약 20°의 낮은 각도')+'에서 촬영하세요.'
    for (const [id,value] of Object.entries({pose:'민트색 선으로 판독한 마커를 표시합니다.',cut:'어두운 부분이 제거될 배경입니다.',reflection:'자홍색은 국소 과노출 후보입니다. 흰 장갑도 표시될 수 있습니다.'})) write($(id),{value,notes:[]})
  }
  display()
}
function display() {
  for (const b of $('modes').children) { b.disabled=!current();select(b,b.dataset.layer===layer) }
  select($('paint'),layer==='mask'&&painting===1)
  select($('erase'),layer==='mask'&&painting===0)
  canvas.classList.toggle('draw',layer==='mask')
  if (current()) showEditor(canvas,current(),layer)
}
function choose(i) {
  selected=i
  $('zoom').value=1; magnify()
  $('threshold').value=current()?.threshold??43
  $('value').value=$('threshold').value
  refresh()
}
function magnify() {
  const factor=+$('zoom').value
  $('scale').value=factor+'×'
  canvas.style.width=100*factor+'%'
  canvas.style.maxWidth=factor===1?'':'none'
}
$('zoom').oninput=magnify
$('threshold').oninput=()=>$('value').value=$('threshold').value
$('radius').oninput=()=>$('size').value=$('radius').value
for (const b of $('modes').children) b.onclick=()=>{ layer=b.dataset.layer;display() }
$('paint').onclick=()=>{ painting=1;layer='mask';display() }
$('erase').onclick=()=>{ painting=0;layer='mask';display() }

const observation=({width,height,points})=>({width,height,points})
const input=({width,height,points,mask,rgba})=>({width,height,points,mask,rgba})
async function upload(files,indices) {
  if (files.length>indices.length) throw new Error('빈칸보다 파일이 많습니다. 기존 사진은 해당 번호에서 교체하세요.')
  invalidate();cameras=null
  for (const [j,file] of files.entries()) {
    const index=indices[j]
    $('progress').textContent=slots[index].label+' · 마커와 누끼 확인 중'
    let p
    try { p=await call({op:'load',file,index}) }
    catch(e) {
      const kept=photos[index]?' 교체하지 못해 기존 사진을 유지합니다.':''
      throw Object.assign(new Error(file.name+' · '+e.message+kept),{index})
    }
    photos[index]={...p,name:file.name,history:[]}
    if (!j) choose(index)
    else $('count').textContent=(17-needed())+' / 17'
  }
  layer='tags'
  choose(indices[0])
  const count=!needed()?17:photos.slice(0,9).every(Boolean)?9:0
  if (count) {
    $('progress').textContent='마커 공동 정렬 중'
    cameras=await call({op:'align',photos:photos.slice(0,count).map(observation)})
  }
  ready()
}
$('many').onclick=()=>$('files').click()
$('one').onclick=()=>$('file').click()
for (const id of ['files','file']) $(id).onchange=e=>{
  const files=[...e.target.files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}))
  e.target.value=''
  if (files.length) run(()=>upload(files,id==='files'?slots.map((_,i)=>i).filter(i=>!photos[i]):[selected]))
}

function remember(undo) {
  const history=current().history
  history.push(undo)
  if (history.length>8) history.shift()
}
async function updateMask(recut=false,clean=false) {
  const p=current()
  invalidate()
  const threshold=recut?+$('threshold').value:null
  const camera=clean?cameras?.[selected]||p.alignment.camera:null
  const {mask,check}=await call({op:'mask',photo:{...input(p),tags:p.tags},threshold,camera})
  if (recut||clean) {
    const old=p.mask.slice(), t=p.threshold
    remember(()=>{p.mask.set(old);p.threshold=t})
    p.mask.set(mask);p.threshold=threshold??p.threshold
  }
  p.check=check;layer='mask'
  $('threshold').value=p.threshold;$('value').value=p.threshold
}
$('recut').onclick=()=>run(()=>updateMask(true))
$('clean').onclick=()=>run(()=>updateMask(false,true))
$('undo').onclick=()=>run(async()=>{ current().history.pop()?.();await updateMask() })
function move(e) {
  if (!drag || drag.pointer!==e.pointerId) return
  const rect=canvas.getBoundingClientRect()
  drag.action.move((e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height)
  showEditor(canvas,current(),layer)
}
canvas.onpointerdown=e=>{
  if (locked || drag || layer!=='mask' || e.button!==0) return
  const {width:w,height:h,mask,rgba:data}=current()
  canvas.setPointerCapture(e.pointerId)
  drag={pointer:e.pointerId,action:stroke({w,h,mask,raw:{data}},+$('radius').value,painting)}
  move(e)
}
canvas.onpointermove=move
canvas.onlostpointercapture=e=>{
  if (!drag || drag.pointer!==e.pointerId) return
  remember(drag.action.finish());drag=null
  run(()=>updateMask())
}

async function compare(index) {
  const pair=await call({op:'compare',index})
  frames=pair;view=index;$('angle').value=index
  showFrames(photos[index],frames,fit)
  $('scope').textContent=index>=17?'두 복원에 쓰지 않은 가상 중간 시점입니다. 대응 사진이 없어 IoU를 계산하지 않습니다.':
    (index<9?'양쪽에 사용한 사진입니다.':'17장 쪽에서만 사용한 사진입니다.')+' IoU는 보정한 누끼와의 일치도입니다. 독립적인 품질 점수가 아닙니다. 날개 끝, 장갑 모서리와 반사 무늬를 비교하세요.'
}
$('build').onclick=()=>run(async()=>{
  invalidate()
  $('progress').textContent='정렬과 복원 준비 중'
  const {models,sets}=await call({op:'build',photos:photos.map(input)})
  cameras=sets[1]
  $('stats').textContent=models.map((m,i)=>(i?17:9)+'장 · '+m.triangles.toLocaleString()+' 삼각형 · 높이 '+m.height.toFixed(1)+'mm · 미투영 '+percent(m.unknown)+' · 최대 RMS '+Math.max(...sets[i].map(c=>c.rms)).toFixed(2)+'px\n'+m.warnings.join(' ')).join('\n')
  fit=true
  await compare(selected)
  $('results').hidden=false
  $('progress').textContent='두 결과를 같은 시점으로 표시합니다.'
  $('results').scrollIntoView({block:'start'})
})
$('angle').onchange=()=>run(async()=>{
  const index=+$('angle').value
  $('angle').value=view
  await compare(index)
})
$('fit').onclick=()=>{fit=!fit;showFrames(photos[view],frames,fit)}
$('actual').onclick=()=>{
  const actual=$('battles').classList.toggle('actual')
  $('actual').textContent=actual?'화면에 맞춤':'원래 크기 844 × 390'
}
choose(0)
