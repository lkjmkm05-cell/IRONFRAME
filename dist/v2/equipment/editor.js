import {equipment,settings,slash} from './mount.js'

const markup=`
<section class="gear-panel" aria-label="무기와 방패 조절">
  <div class="gear-bar"><strong>무기 붙이기</strong><button id="gear-done">격납고로</button></div>
  <div class="gear-scroll">
    <label>붙일 곳 <select id="gear-type"><option value="blade">오른손 · 칼이나 창</option><option value="gun">오른손 · 총</option><option value="shield">왼팔 · 방패</option></select></label>
    <details id="gear-input"><summary>부품 사진 선택</summary>
      <p>로봇에서 뺀 부품만 단색 배경에 놓으세요. 칼끝과 총구는 오른쪽, 방패의 위는 사진 위로 향하게 찍으세요.</p>
      <label>옆면 (필수)<input id="gear-side" type="file" accept="image/*"></label>
      <label>반대쪽 (선택)<input id="gear-back" type="file" accept="image/*"></label>
      <label>얇은 쪽 (선택)<input id="gear-top" type="file" accept="image/*"></label>
      <p>반대쪽은 뒤집어서, 얇은 쪽은 긴 변을 가로로 놓고 찍으세요.</p>
      <button id="gear-build">사진으로 붙이기</button>
    </details>
    <p role="status" id="gear-note"></p>
    <button id="gear-cancel" hidden>만들기 취소</button>
    <div id="gear-adjust" hidden>
      <p>사진에서 손으로 잡을 자리를 누르거나 끌어 옮기세요.</p>
      <canvas id="grip-pad" aria-label="사진에서 잡을 위치"></canvas>
      <label>크기 <input id="gear-size" type="range" min="0.45" max="1.6" step=".01"></label>
      <label>각도 <input id="gear-angle" type="range" min="-180" max="180" step="1"></label>
      <div class="gear-row"><button id="gear-flip" aria-pressed="false">좌우 뒤집기</button><button id="gear-remove">떼기</button></div>
    </div>
  </div>
</section>`

export function editor(actor,{done,changed,labels}){
  const panel=document.getElementById('gear'),items={},mounted={}
  panel.innerHTML=markup
  const $=id=>panel.querySelector('#'+id),kind=$('gear-type'),note=$('gear-note'),canvas=$('grip-pad')
  const slot=()=>kind.value==='shield'?'left':'right'
  let job,revision=0
  function stop(){
    revision++;job?.terminate();job=null
    $('gear-cancel').hidden=true;$('gear-build').disabled=false
  }
  function draw(){
    const item=items[slot()],photo=mounted[slot()]?.front
    if(!photo)return
    const w=canvas.width=photo.width,h=canvas.height=photo.height,ctx=canvas.getContext('2d')
    ctx.drawImage(photo,0,0)
    const x=w*item.adjust.u,y=h*item.adjust.v,r=Math.max(w,h)*.025
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI)
    ctx.strokeStyle='#101923';ctx.lineWidth=r*.65;ctx.stroke()
    ctx.strokeStyle='white';ctx.lineWidth=r*.25;ctx.stroke()
  }
  function sync(){
    const item=items[slot()],adjust=item?.adjust
    $('gear-adjust').hidden=!item
    $('gear-input').open=!item
    if(adjust){
      $('gear-size').value=adjust.scale;$('gear-angle').value=adjust.angle
      $('gear-flip').setAttribute('aria-pressed',adjust.flip)
      draw()
    }
    actor.slash=items.right?.type==='blade'?slash:null
    labels(!!actor.slash)
  }
  function clearFiles(){for(const k of ['side','back','top'])$('gear-'+k).value=''}
  kind.onchange=()=>{stop();clearFiles();note.textContent='';sync()}
  async function install(key,item,version){
    const next=await equipment(actor,item)
    if(version!==revision){next.dispose();return false}
    next.attach()
    mounted[key]?.dispose();mounted[key]=next;items[key]=item
    sync()
    return true
  }
  function fail(message){stop();note.textContent=message}
  $('gear-build').onclick=()=>{
    const files=Object.fromEntries(['side','back','top'].map(k=>[k,$('gear-'+k).files[0]]))
    if(!files.side){note.textContent='옆면 사진을 먼저 넣어 주세요.';return}
    stop()
    const version=revision,key=slot(),type=kind.value
    try{
      job=new Worker(new URL('./worker.js?v=2',import.meta.url),{type:'module'})
      $('gear-cancel').hidden=false;$('gear-build').disabled=true
      note.textContent='사진 읽는 중'
      job.onerror=job.onmessageerror=()=>{if(version===revision)fail('무기 작업이 중단되었습니다. 격납고로 돌아가거나 다시 시도하세요.')}
      job.onmessage=async({data})=>{
        if(version!==revision)return
        if(data.progress){note.textContent=data.progress;return}
        if(data.error)return fail(data.error)
        try{
          const item={...data.result,adjust:settings(type)}
          if(!await install(key,item,version))return
          changed({slot:key,item})
          clearFiles();note.textContent=key==='left'?'왼팔에 붙였습니다.':'오른손에 붙였습니다.'
          stop()
        }catch(e){if(version===revision)fail(e.message)}
      }
      job.postMessage({files,type})
    }catch(e){fail('사진 작업을 시작하지 못했습니다. '+e.message)}
  }
  function adjust(values){
    const key=slot(),item=items[key]
    if(!item)return
    Object.assign(item.adjust,values)
    mounted[key].adjust();draw()
    $('gear-flip').setAttribute('aria-pressed',item.adjust.flip)
    changed({slot:key,adjust:{...item.adjust}})
  }
  function grip(e){
    const b=canvas.getBoundingClientRect(),unit=v=>Math.max(0,Math.min(1,v))
    adjust({u:unit((e.clientX-b.left)/b.width),v:unit((e.clientY-b.top)/b.height)})
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);grip(e)}
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))grip(e)}
  $('gear-size').oninput=e=>adjust({scale:Number(e.target.value)})
  $('gear-angle').oninput=e=>adjust({angle:Number(e.target.value)})
  $('gear-flip').onclick=()=>adjust({flip:!items[slot()].adjust.flip})
  $('gear-remove').onclick=()=>{
    stop()
    const key=slot()
    mounted[key]?.dispose();delete mounted[key];delete items[key]
    changed({slot:key,item:null});note.textContent='떼었습니다.';sync()
  }
  $('gear-cancel').onclick=()=>{stop();note.textContent='무기 만들기를 취소했습니다.'}
  $('gear-done').onclick=()=>{stop();done()}
  return {open(){kind.value=items[slot()]?.type??kind.value;sync()},async restore(saved){
    for(const [key,item] of Object.entries(saved))try{await install(key,item,revision)}
    catch(e){note.textContent=e.message}
  }}
}
