import {equipment,settings,slash,brace} from './mount.js'
import {guides,turned} from './guide.js'
import {equipBlade} from './blade.js'
import {sample} from './models.js'
import {weapons} from './melee.js'

const views=['side','back','top']

const markup=`
<section class="gear-panel" aria-label="무기와 방패 조절">
  <div class="gear-bar"><strong>무기 붙이기</strong><button id="gear-done">격납고로</button></div>
  <div class="gear-scroll">
    <label>붙일 곳 <select id="gear-type"><option value="blade">오른손 · 칼이나 창</option><option value="sheath">왼쪽 허리 · 칼집</option><option value="gun">오른손 · 총</option><option value="shield">왼팔 · 방패</option></select></label>
    <div id="gear-melee">
      <label>근접 종류 <select id="gear-kind"><option value="">기본 베기</option>${Object.values(weapons).map(w=>`<option value="${w.id}">${w.name}</option>`).join('')}</select></label>
      <button id="gear-sample">내장 카타나 장착</button>
    </div>
    <p id="gear-case" hidden>카타나를 고른 뒤 칼집을 붙이세요. 칼집을 떼면 항상 칼을 들고 싸웁니다.</p>
    <button id="gear-saya" hidden>내장 칼집 붙이기</button>
    <details id="gear-input"><summary>부품 사진 선택</summary>
      <p id="gear-lead"></p>
      <div class="gear-shots">${views.map(k=>`<label class="gear-shot" id="shot-${k}"><span class="gear-pic"></span><b></b><small></small><input id="gear-${k}" type="file" accept="image/*"></label>`).join('')}</div>
      <p>부품과 색이 많이 다른 바닥에 그림처럼 반듯하게 놓으세요. 첫 사진만 있어도 됩니다.</p>
      <button id="gear-build">사진으로 붙이기</button>
    </details>
    <p role="status" id="gear-note"></p>
    <button id="gear-cancel" hidden>만들기 취소</button>
    <div id="gear-adjust" hidden>
      <div id="gear-photo"><p id="gear-check"></p>
      <div class="gear-row"><button id="gear-tip"></button><button id="gear-over"></button></div>
      <p id="gear-point"></p>
      <label id="gear-edge">지정할 위치 <select id="gear-pin"><option value="grip">잡을 자리</option><option value="edge">칼날 시작점</option></select></label>
      <canvas id="grip-pad" aria-label="사진에서 잡을 위치"></canvas></div>
      <div id="gear-offset">
        ${['좌우','높이','앞뒤'].map((name,i)=>`<label>${name}<input type="range" id="gear-${'xyz'[i]}" min="-.08" max=".08" step=".002"></label>`).join('')}
      </div>
      <label>크기 <input id="gear-size" type="range" min="0.45" max="1.6" step=".01"></label>
      <label id="gear-round">볼록함 <input id="gear-bulge" type="range" min="0" max="2" step=".05"></label>
      <label>각도 <input id="gear-angle" type="range" min="-180" max="180" step="1"></label>
      <div class="gear-row"><span></span><button id="gear-remove">떼기</button></div>
    </div>
  </div>
</section>`

export function editor(actor,{done,changed,labels}){
  const panel=document.getElementById('gear'),items={},mounted={}
  panel.innerHTML=markup
  const $=id=>panel.querySelector('#'+id),kind=$('gear-type'),note=$('gear-note'),canvas=$('grip-pad')
  const choice=$('gear-kind'),pin=$('gear-pin')
  const slot=()=>kind.value==='sheath'?'sheath':kind.value==='shield'?'left':'right'
  let job,revision=0
  // 고른 사진을 안내 그림 자리에 보여 줘, 그림과 같은 방향인지 바로 견줄 수 있게 한다.
  function shots(){
    const guide=guides[kind.value]
    $('gear-lead').textContent='로봇에서 뺀 '+guide.lead
    for(const k of views){
      const box=$('shot-'+k),file=$('gear-'+k).files[0],[name,how,picture]=guide[k],pic=box.querySelector('.gear-pic')
      box.querySelector('b').textContent=name+(k==='side'?' (필수)':'')
      box.querySelector('small').textContent=file?'다시 고르기':how
      box.classList.toggle('filled',!!file)
      pic.innerHTML=picture
      if(!file)continue
      const img=new Image(),url=URL.createObjectURL(file)
      img.alt=name+' 사진';img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url
      pic.append(img)
    }
  }
  function stop(){
    revision++;job?.terminate();job=null
    $('gear-cancel').hidden=true;$('gear-build').disabled=false
  }
  function draw(){
    const item=items[slot()],photo=mounted[slot()]?.front
    if(!photo)return
    const w=canvas.width=photo.width,h=canvas.height=photo.height,ctx=canvas.getContext('2d')
    ctx.drawImage(photo,0,0)
    const a=item.adjust,r=Math.max(w,h)*.022
    function mark(u,v,color){
      ctx.beginPath();ctx.arc(w*u,h*v,r,0,2*Math.PI)
      ctx.strokeStyle='#101923';ctx.lineWidth=r*.65;ctx.stroke()
      ctx.strokeStyle=color;ctx.lineWidth=r*.25;ctx.stroke()
    }
    mark(a.u,a.v,'white')
    if(item.kind==='katana'&&item.type==='blade')mark(a.edgeU??(a.flip?.76:.24),a.edgeV??.5,'#ffb94a')
  }
  function sampleLabel(){
    $('gear-sample').textContent='내장 '+(weapons[choice.value]??weapons.katana).name+' 장착'
  }
  function sync(){
    actor.ready=null
    const item=items[slot()],adjust=item?.adjust
    const blade=kind.value==='blade',caseMode=kind.value==='sheath'
    $('gear-melee').hidden=!blade
    $('gear-case').hidden=!caseMode
    $('gear-saya').hidden=!caseMode
    $('gear-offset').hidden=!caseMode
    $('gear-photo').hidden=!!item?.builtin
    $('gear-edge').hidden=!blade||item?.kind!=='katana'
    $('gear-point').textContent=caseMode?'사진에서 칼집 입구의 중심을 찍으세요.':blade&&item?.kind==='katana'?'잡을 자리(흰색)와 칼날 시작점(주황색)을 각각 골라 사진에 찍으세요.':'사진에서 로봇이 잡을 자리를 누르거나 끌어 옮기세요.'
    if(blade&&item?.type==='blade')choice.value=item.kind??''
    sampleLabel()
    $('gear-adjust').hidden=!item||item.type!==kind.value
    $('gear-input').open=$('gear-adjust').hidden
    if(adjust){
      $('gear-size').value=adjust.scale;$('gear-angle').value=adjust.angle
      $('gear-round').hidden=item.type!=='shield';$('gear-bulge').value=adjust.bulge??1
      if(caseMode)for(const k of 'xyz')$('gear-'+k).value=adjust[k]??0
      const guide=guides[item.type]
      $('gear-check').textContent=guide.check+' 빠진 부분이 있으면 바닥색을 바꿔 다시 찍으세요.'
      $('gear-tip').hidden=!guide.tip;$('gear-tip').textContent=guide.tip??''
      $('gear-over').textContent=guide.over
      draw()
    }
    equipBlade(actor,mounted.right,mounted.sheath)
    actor.slash=items.right?.type==='blade'&&!actor.weapon?slash:null
    actor.gun=items.right?.type==='gun'?mounted.right:null
    actor.shield=!!items.left
    actor.brace=actor.gun||actor.shield?brace:null
    labels({right:items.right?.type,shield:actor.shield,weapon:actor.weapon,sheath:actor.sheath})
  }
  function clearFiles(){for(const k of views)$('gear-'+k).value='';shots()}
  for(const k of views)$('gear-'+k).onchange=shots
  kind.onchange=()=>{stop();pin.value='grip';clearFiles();note.textContent='';sync()}
  async function install(key,item,version){
    const next=await equipment(actor,item)
    if(version!==revision){next.dispose();return false}
    next.attach()
    mounted[key]?.dispose();mounted[key]=next;items[key]=item
    sync()
    return true
  }
  choice.onchange=()=>{
    stop();sampleLabel()
    const item=items.right
    if(item?.type!=='blade')return
    if(item.builtin){
      note.textContent='내장 장착을 누르거나 새 사진을 붙이면 선택한 종류로 바뀝니다.'
      return
    }
    item.kind=choice.value
    changed({slot:'right',item});sync()
  }
  $('gear-sample').onclick=$('gear-saya').onclick=async()=>{
    stop()
    const version=revision
    try{
      const key=slot(),item=sample(kind.value,choice.value||'katana')
      if(!await install(key,item,version))return
      changed({slot:key,item})
      note.textContent=key==='sheath'?'칼집을 붙였습니다.':item.kind==='saber'?'빔 세이버를 장착했습니다. J를 누르고 있으면 좌우로 번갈아 벱니다.':'카타나를 장착했습니다. 칼집은 왼쪽 허리에서 따로 붙일 수 있습니다.'
    }catch(e){fail(e.message)}
  }
  function fail(message){stop();note.textContent=message}
  $('gear-build').onclick=()=>{
    const files=Object.fromEntries(views.map(k=>[k,$('gear-'+k).files[0]]))
    if(!files.side){note.textContent=guides[kind.value].side[0]+' 사진을 먼저 넣어 주세요.';return}
    stop()
    const version=revision,key=slot(),type=kind.value
    try{
      job=new Worker(new URL('./worker.js?v=5',import.meta.url),{type:'module'})
      $('gear-cancel').hidden=false;$('gear-build').disabled=true
      note.textContent='사진 읽는 중'
      job.onerror=job.onmessageerror=()=>{if(version===revision)fail('무기 작업이 중단되었습니다. 격납고로 돌아가거나 다시 시도하세요.')}
      job.onmessage=async({data})=>{
        if(version!==revision)return
        if(data.progress){note.textContent=data.progress;return}
        if(data.error)return fail(data.error)
        try{
          const {note:remark,hold,...result}=data.result,item={...result,adjust:settings(type)}
          if(type==='blade')item.kind=choice.value
          if(type==='sheath')Object.assign(item,{type,adjust:{...settings('blade'),u:.02,x:0,y:0,z:0}})
          if(hold){const {grips,...spot}=hold;item.grips=grips;Object.assign(item.adjust,spot)}
          if(!await install(key,item,version))return
          changed({slot:key,item})
          clearFiles();note.textContent=(key==='sheath'?'왼쪽 허리에 붙였습니다.':key==='left'?'왼팔에 붙였습니다.':'오른손에 붙였습니다.')+(remark?' '+remark:'')
          stop()
        }catch(e){if(version===revision)fail(e.message)}
      }
      job.postMessage({files,type:type==='sheath'?'blade':type})
    }catch(e){fail('사진 작업을 시작하지 못했습니다. '+e.message)}
  }
  function adjust(values){
    const key=slot(),item=items[key]
    if(!item)return
    Object.assign(item.adjust,values)
    if(key==='right'&&actor.weapon)actor.ready={melee:{move:'ready'}}
    mounted[key].adjust();draw()
    changed({slot:key,adjust:{...item.adjust}})
  }
  function grip(e){
    const b=canvas.getBoundingClientRect(),unit=v=>Math.max(0,Math.min(1,v))
    const u=unit((e.clientX-b.left)/b.width),v=unit((e.clientY-b.top)/b.height)
    adjust(!$('gear-edge').hidden&&pin.value==='edge'?{edgeU:u,edgeV:v}:{held:true,u,v})
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);grip(e)}
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))grip(e)}
  for(const k of 'xyz')$('gear-'+k).oninput=e=>adjust({[k]:Number(e.target.value)})
  $('gear-size').oninput=e=>adjust({scale:Number(e.target.value)})
  $('gear-bulge').oninput=e=>adjust({bulge:Number(e.target.value)})
  $('gear-angle').oninput=e=>adjust({angle:Number(e.target.value)})
  for(const which of ['tip','over'])$('gear-'+which).onclick=()=>{const item=items[slot()];adjust(turned(item.type,item.adjust,which,item.grips))}
  $('gear-remove').onclick=()=>{
    stop()
    const key=slot()
    mounted[key]?.dispose();delete mounted[key];delete items[key]
    changed({slot:key,item:null});note.textContent='떼었습니다.';sync()
  }
  $('gear-cancel').onclick=()=>{stop();note.textContent='무기 만들기를 취소했습니다.'}
  $('gear-done').onclick=()=>{stop();done()}
  shots()
  return {resetLabels:()=>labels({shield:false}),open(){kind.value=items[slot()]?.type??kind.value;shots();sync()},async restore(saved){
    for(const [key,item] of Object.entries(saved))try{await install(key,item,revision)}
    catch(e){note.textContent=e.message}
  }}
}
