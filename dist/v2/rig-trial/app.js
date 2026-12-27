import {modes,pose,sides} from './motion.js'
import {scene} from './scene.js'
const $=id=>document.getElementById(id)
const names={root:'골반',chest:'가슴',head:'머리',pack:'백팩',wing:'날개',guard:'어깨 장갑',arm:'위팔',fore:'팔뚝',hand:'손',thigh:'허벅지',shin:'종아리',foot:'발',skirt:'허리 장갑'}
const name=k=>names[k]||((k.endsWith('R')?'오른':'왼')+' '+names[k.slice(0,-1)])
const pair=s=>name(s.a)+' · '+name(s.b)
const slips=f=>Math.max(0,...Object.values(f.supports).map(s=>s.slip))
const nonAdj=f=>f.collision.filter(h=>!h.adjacent)
const pct=x=>x<1e-10?'0.000%':(100*x).toFixed(3)+'%'
const largest=(arr,fn)=>arr.reduce((best,v,i)=>fn(v)>fn(arr[best])?i:best,0)
const modesList=Object.keys(modes)
function button(id,pressed){$(id).setAttribute('aria-pressed',pressed)}
function stat(id,number,detail){
  $(id).querySelector('strong').textContent=number
  $(id).querySelector('small').textContent=detail
}
async function run(data){
  const {rig,analysis}=data
  const view={yaw:-.84,elev:.13,zoom:1,pan:0,pins:false,warn:false,style:'photo',cover:true}
  const draw=await scene(data,$)
  let mode='walk',t=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,last=0,dirty=true
  $('about').textContent='17장 복원 모델　·　'+rig.keys.length+'개 강체 파츠　·　'+Object.keys(rig.pins).length+'개 수동 핀'
  const r={}
  for(const m of modesList){
    const frames=analysis[m],row=$('rows').insertRow()
    r[m]=row
    const summary=[modes[m].label,pct(Math.max(...frames.map(f=>f.gap.length))/rig.height),pct(Math.max(...frames.map(f=>f.stretch))),frames.filter(f=>nonAdj(f).length).length+' / '+frames.length+'자세',pct(Math.max(...frames.map(slips))/rig.height)]
    for(const s of summary)row.insertCell().textContent=s
  }
  function redraw(){
    const frames=analysis[mode],idx=Math.round(t*frames.length)%frames.length
    const f=frames[idx],current=pose(rig,mode,view.warn?idx/frames.length:t)
    draw(current,view,f)
    const gap=f.gap,other=nonAdj(f),hit=other[0]||f.collision[0]
    stat('gap',pct(gap.length/rig.height),pair(gap)+' · 같은 경계점 사이 거리')
    stat('stretch',pct(f.stretch),'원본 삼각형 세 변의 최대 길이 변화율')
    stat('hit',other.length+'쌍 + 인접 '+(f.collision.length-other.length)+'쌍',hit?(hit.adjacent?'인접 교차　':'비인접 교차　')+pair(hit):'교차한 표면이 없습니다.')
    const feet=sides.filter(s=>current.feet[s].planted).map(s=>name('foot'+s).replace(' ','')).join(' · ')
    stat('slip',pct(slips(f)/rig.height),'고정된 바닥 기준 · '+(Object.keys(f.supports).length||0)+'발 접지')
    $('ground').textContent=feet+' 접지'
    $('sample').textContent='표본 '+String(idx+1).padStart(2,'0')+' / '+frames.length
    $('time').value=t*1000;$('frame').textContent=(t*modes[mode].period).toFixed(2)+' s'
    $('play').textContent=playing?'Ⅱ':'▶'
    $('play').setAttribute('aria-label',playing?'일시 정지':'재생')
    $('mode').textContent=modes[mode].label
    document.querySelectorAll('[data-mode]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.mode===mode))
    for(const m of modesList)r[m].classList.toggle('active',m===mode)
    for(const id of ['photo','plain','parts'])button(id,view.style===id)
    dirty=false
  }
  function tick(now){
    const dt=last?Math.min(.12,(now-last)/1000):0;last=now
    if(playing){
      t+=dt*Number($('rate').value)/modes[mode].period
      if(t>=1){
        if($('auto').checked)mode=modesList[(modesList.indexOf(mode)+1)%modesList.length]
        t%=1
      }
    }
    if(playing||dirty)redraw()
    requestAnimationFrame(tick)
  }
  function at(time){playing=false;t=time;dirty=true}
  function play(){playing=!playing;dirty=true}
  for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{
    mode=b.dataset.mode;t=0;playing=true;dirty=true
  }
  $('time').oninput=()=>at(Math.min(.999,Number($('time').value)/1000))
  $('step').onclick=()=>at(((Math.round(t*64)+1)%64)/64)
  $('play').onclick=play
  $('peak').onclick=()=>at(modes[mode].peak)
  for(const id of ['cover','pins','warn'])$(id).onchange=()=>{view[id]=$(id).checked;dirty=true}
  for(const id of ['photo','plain','parts'])$(id).onclick=()=>{view.style=id;dirty=true}
  for(const [id,score] of Object.entries({gap:f=>f.gap.length,stretch:f=>f.stretch,slip:slips,hit:f=>nonAdj(f).length*100+f.collision.length})){
    $(id).onclick=()=>{
      view.warn=$('warn').checked=id==='gap'||id==='hit'
      view.pins=$('pins').checked=id==='slip'
      if(id==='stretch')view.style='parts'
      const samples=analysis[mode]
      at(largest(samples,score)/samples.length)
    }
  }
  const zoom=by=>{view.zoom=Math.min(2.45,Math.max(.68,view.zoom*by));dirty=true}
  $('in').onclick=()=>zoom(1.18);$('out').onclick=()=>zoom(1/1.18)
  for(const [id,yaw] of Object.entries({front:0,side:-Math.PI/2,tilt:-.84,reset:-.84})){
    $(id).onclick=()=>{
      view.yaw=yaw;view.elev=id==='front'||id==='side'?.04:.13
      if(id==='reset'){view.zoom=1;view.pan=0}
      dirty=true
    }
  }
  const el=$('stage')
  let start
  el.onpointerdown=e=>{
    if(!e.isPrimary||e.target.closest('button'))return
    el.setPointerCapture(e.pointerId)
    start=[e.clientX,e.clientY,view.yaw,view.elev,view.pan,e.shiftKey||view.zoom>1.25]
  }
  el.onlostpointercapture=()=>start=null
  el.onpointermove=e=>{
    if(!e.isPrimary||!start)return
    const [x,y,yaw,elev,pan,move]=start
    view.yaw=yaw+(x-e.clientX)*.01
    if(move)view.pan=Math.max(-.42,Math.min(.42,pan+(e.clientY-y)/el.clientHeight/view.zoom))
    else view.elev=Math.max(-.28,Math.min(1.4,elev+(e.clientY-y)*.008))
    dirty=true
  }
  el.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.001))}
  $('full').onclick=()=>{$('dialog').showModal();dirty=true}
  $('close').onclick=()=>$('dialog').close()
  document.addEventListener('keydown',e=>{
    if(e.code==='Space'&&e.target===document.body){e.preventDefault();play()}
  })
  new ResizeObserver(()=>dirty=true).observe(el)
  $('loader').hidden=true;$('desk').hidden=false
  redraw();document.body.dataset.ready='1'
  requestAnimationFrame(tick)
}
function fail(e){
  console.error(e.stack)
  $('desk').hidden=true;$('loader').hidden=false
  $('message').textContent='실행할 수 없습니다. '+e.message+' · 모델이 포함된 HTML과 WebGL 2 지원 여부를 확인하세요.'
}
const tag=$('rig-data')
if(tag){
  const data=JSON.parse(tag.textContent);tag.remove()
  run(data).catch(fail)
}else{
  $('message').textContent='모델이 포함된 IRONFRAME-Rig17.html을 선택하세요. 내장된 데이터만 이 브라우저에서 읽습니다.'
  $('file').hidden=false
  $('file').onchange=async()=>{
    try{
      const file=$('file').files[0]
      if(!file)return
      if(file.size>50*1024*1024)throw Error('파일이 너무 큽니다.')
      const body=await file.text()
      const match=body.match(/<script type="application\/json" id="rig-data">([^<]+)<\/script>/)
      if(!match)throw Error('리깅 데이터를 찾지 못했습니다.')
      const data=JSON.parse(match[1])
      const {mesh,map,rig}=data
      $('file').disabled=true
      $('message').textContent='동작 4개에서 분할 경계, 장갑 변형, 표면 교차와 발 접지를 다시 측정하고 있습니다.'
      const worker=new Worker('./worker.js',{type:'module'})
      try{
        data.analysis=await new Promise((resolve,reject)=>{
          worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.analysis)
          worker.onerror=e=>reject(Error(e.message||'분석 Worker를 시작할 수 없습니다.'))
          worker.postMessage({mesh,map,rig})
        })
      }finally{worker.terminate()}
      await run(data)
    }catch(e){fail(e)}finally{$("file").disabled=false}
  }
}
