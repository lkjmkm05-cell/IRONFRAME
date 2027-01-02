import * as T from '../../t.js'
import {classify} from './fit.js'
import {journal} from './edits.js'
import {mend} from './mend.js'
import {surfaceBrush,specks} from './brush.js'
import {weld} from './bake.js'
import {body} from './body.js'
import {modes} from '../rig-trial/motion.js'
import {blockers,compact,complete} from '../auto/session.js'
import {hosted,receive,send} from '../auto/frame.js'

const $=id=>document.getElementById(id)
const text=(id,v)=>$(id).textContent=v
const active=(el,on)=>{el.classList.toggle('on',on);el.setAttribute('aria-pressed',String(on))}
const buttons=(id,fn)=>[...$(id).querySelectorAll('button')].forEach(fn)
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const names={root:'골반',chest:'몸통',pack:'백팩',head:'머리',thigh:'허벅지',shin:'종아리',foot:'발',
  arm:'위팔',fore:'팔뚝',hand:'손',skirt:'허리 장갑',guard:'어깨 장갑',wing:'날개'}
const joints={thigh:'고관절',shin:'무릎',foot:'발목',arm:'어깨',fore:'팔꿈치',hand:'손목',head:'목',chest:'허리'}
function title(key,pin=false){
  const side=key.endsWith('R')?'오른쪽 ':key.endsWith('L')?'왼쪽 ':''
  const base=side?key.slice(0,-1):key
  return side+((pin&&joints[base])||names[base])
}
function blob(b64,type){
  const raw=atob(b64),bytes=new Uint8Array(raw.length)
  for(let j=0;j<raw.length;j++)bytes[j]=raw.charCodeAt(j)
  return new Blob([bytes],{type})
}
async function picture(file){
  const image=new Image(),url=URL.createObjectURL(file)
  image.src=url
  try{await image.decode()}finally{URL.revokeObjectURL(url)}
  return image
}
async function load(data){
  // 이미 만든 로봇은 사진 없이 저장한 모양과 관절을 그대로 연다.
  if(data.packed){
    const {rig,labels}=complete(data.rig,data.labels)
    return {...data,rig,labels,image:await picture(data.texture)}
  }
  const source=$('rig-worker')
  const workerURL=source?URL.createObjectURL(new Blob([source.textContent],{type:'text/javascript'})):new URL('worker.js?v=2',import.meta.url)
  const worker=new Worker(workerURL,{type:source?'classic':'module'})
  try{
    const result=await new Promise((ok,fail)=>{
      worker.onmessage=e=>e.data.error?fail(new Error(e.data.error)):ok(e.data)
      worker.onerror=e=>fail(new Error(e.message||'브라우저에서 작업 스레드를 시작할 수 없습니다.'))
      if(data.mesh)worker.postMessage({mesh:blob(data.mesh,'application/gzip')})
      else worker.postMessage(data)
    })
    return {...result,image:await picture(result.texture||blob(data.atlas,'image/webp'))}
  }finally{
    worker.terminate()
    if(source)URL.revokeObjectURL(workerURL)
  }
}

const bones=[['root','chest'],['chest','head'],['chest','pack']]
for(const s of ['R','L']){
  for(const chain of [['root','thigh','shin','foot'],['chest','arm','fore','hand'],['pack','wing'],['root','skirt']]){
    for(let i=1;i<chain.length;i++)bones.push([chain[i-1]+(i>1?s:''),chain[i]+s])
  }
}

export async function review(data){
  if(data.comparison){
    $('comparison').src='data:image/png;base64,'+data.comparison
    const s=data.metrics.seams
    text('metric','기존 경계 '+s.edges.toLocaleString()+'곳의 평균 RGB 차이  '+s.before.toFixed(2)+' → '+s.after.toFixed(2)+'  (0–255)')
  }else document.querySelector('[data-tab=photo]').hidden=true
  const {packed,rig,labels,image,texture,angles}=await load(data)
  const base={...rig,pins:Object.fromEntries(Object.entries(rig.pins).map(([k,p])=>[k,[...p]]))}
  const edits=journal(rig.pins,[...data.manual??[]].map(i=>[i,labels[i]])),keys=rig.keys,height=rig.height
  const overlay=$('overlay'),ctx=overlay.getContext('2d')
  const renderer=new T.WebGLRenderer({canvas:$('webgl'),alpha:true,antialias:true})
  const scene=new T.Scene(),camera=new T.OrthographicCamera()
  const light=new T.DirectionalLight(0xffffff,1.9)
  light.position.set(-2,4,3)
  scene.add(light,new T.HemisphereLight(0xdcefff,0x738598,1.8))
  const unit=body(scene,packed,rig,image,!!texture)
  window.addEventListener('pagehide',e=>{if(!e.persisted)unit.dispose()})
  const brush=surfaceBrush(renderer,unit.bind.geometry)
  const center=new T.Vector3(0,rig.ground+height/2,0)
  const grid=new T.GridHelper(height*6,48,0x568297,0x4b6676)
  grid.material.transparent=true;grid.material.opacity=.46
  grid.position.y=rig.ground-height*.004
  scene.add(grid)
  if(data.saved)text('deploy','저장')
  let tab='motion',mode='walk',phase=0,paused=false,speed=1,az=-38,el=6,zoom=1
  let showParts=false,caps=true,pick=false,drag=null,W,H,ratio,dirty=true
  let near,auto=labels,current=labels.slice(),triangles,aim=center
  let last=performance.now()
  // 다리 없는 기체의 다리 관절은 계산에만 쓴다.
  const shown=k=>!rig.anatomy?.skirt||!/^(thigh|shin|foot|skirt)/.test(k),pins=Object.keys(rig.pins).filter(shown)
  for(const k of pins)$('pivot').add(new Option(title(k,true),k))
  keys.forEach((k,i)=>$('brush').add(new Option(title(k),i)))
  $('pivot').value=shown('shinR')?'shinR':'chest'
  $('brush').value=keys.indexOf($('pivot').value)
  function selectPart(i){
    $('brush').value=i
    $('swatch').style.background='#'+unit.palette[i].getHexString()
    pick=false;active($('pick'),false)
  }
  function resetView(){
    aim=center;zoom=1;el=tab==='motion'?6:0
  }
  function refresh(rebind=true){
    if(rebind){
      // 옮긴 핀에 맞춰 팔 영역과 걸음도 다시 정한다.
      Object.assign(rig,mend(packed,base,edits.pins))
      auto=classify(packed,rig)
      current=auto.slice()
      for(const [id,group] of edits.overrides)current[id]=group
      triangles=unit.rebuild(current,edits.overrides)
      const count=edits.counts(auto)
      text('count','관절 '+count.pins+'개 · 파츠 '+count.parts+'개')
      text('details','브러시 '+count.strokes+'회 · 수정한 면 '+count.faces.toLocaleString()+'개')
      $('undo').disabled=$('reset').disabled=!count.canUndo
    }
    const moving=tab==='motion'
    $('motion').hidden=!moving
    $('edit').hidden=moving
    for(const id of ['pins','paint'])$(id).hidden=id!==tab
    $('work').hidden=tab==='photo';$('photo').hidden=tab!=='photo'
    buttons('tabs',b=>active(b,b.dataset.tab===tab))
    buttons('modes',b=>active(b,b.dataset.m===mode))
    buttons('angles',b=>active(b,Number(b.dataset.az)===az))
    text('pause',paused?'재생':'정지')
    active($('joint'),caps);active($('parts'),showParts)
    text('speed',speed+'×')
    text('label',moving?modes[mode].label+'   /   '+(caps?triangles:unit.exteriorCount()).toLocaleString()+' 면':
      tab==='pins'?title($('pivot').value,true):title(keys[+$('brush').value]))
    text('badge',moving?'MOTION   /   03':tab==='pins'?'PINS   /   '+pins.length:'PARTS   /   '+keys.length)
    const empty=keys.filter((k,i)=>!current.includes(i)&&shown(k)&&!(rig.anatomy&&/^(skirt|wing|pack|guard)/.test(k)))
    text('status',empty.length?'빈 파츠 · '+empty.map(k=>title(k)).join(', ')+' · 파츠 칠하기에서 칠해 주세요.':'')
    if(hosted){
      const {missing,stride}=blockers(rig,current)
      $('deploy').disabled=!!missing.length||stride
    }
    text('help',moving?'관절 덮개를 끄면 원래 절단면이 드러납니다. 어깨와 골반의 겹침을 확인하세요.':
      '좌우는 기체 기준입니다. '+(data.packed?'아래 단추를 눌러야 고친 내용이 저장됩니다.':'수정은 이 화면에서만 유지되며 새로 열면 자동값으로 돌아갑니다.'))
    dirty=true
  }
  function resize(){
    W=overlay.clientWidth;H=overlay.clientHeight
    if(!W||!H)return
    ratio=Math.min(2,devicePixelRatio||1)
    renderer.setPixelRatio(ratio);renderer.setSize(W,H,false)
    overlay.width=W*ratio;overlay.height=H*ratio
    ctx.setTransform(ratio,0,0,ratio,0,0)
    dirty=true
  }
  function view(){
    const a=az*Math.PI/180,e=el*Math.PI/180
    camera.position.set(Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e)).multiplyScalar(4*height).add(aim)
    camera.lookAt(aim);camera.updateMatrixWorld()
    const size=Math.max(.594,(mode==='kick'&&tab==='motion'?.59:.355)*H/W)*height/zoom
    camera.top=size;camera.bottom=-size;camera.right=size*W/H;camera.left=-camera.right
    camera.near=.01*height;camera.far=10*height
    camera.updateProjectionMatrix()
  }
  function points(){
    const out={}
    for(const id of pins){
      const xyz=drag?.key===id?drag.next:rig.pins[id]
      const p=new T.Vector3(...xyz).project(camera)
      out[id]=[(p.x+1)*W/2,(1-p.y)*H/2]
    }
    return out
  }
  function ring(x,y,r,col,fill){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    ctx.lineWidth=2;ctx.strokeStyle=col;ctx.stroke()
  }
  function overlayPins(){
    const p=points(),selected=$('pivot').value
    for(const [a,b] of bones){
      if(!shown(b))continue
      ctx.beginPath();ctx.moveTo(...p[a]);ctx.lineTo(...p[b])
      for(const [width,color] of [[5,'#071824c7'],[2,'#8ef8e0']]){
        ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
      }
    }
    for(const k of pins){
      if(k===selected)continue
      ring(...p[k],6,'white','#134958')
    }
    ring(...p[selected],11,'#132e39','#ffbf47')
    ring(...p[selected],4,'white','#272619')
  }
  function frame(now){
    requestAnimationFrame(frame)
    const dt=Math.min(.1,(now-last)/1000);last=now
    if(tab==='photo'||!W||!H)return
    if(tab==='motion'&&!paused){
      phase=(phase+dt*speed/modes[mode].period)%1
      dirty=true
    }
    if(!dirty)return
    dirty=false
    view()
    $('seek').value=Math.round(phase*1000)
    ctx.clearRect(0,0,W,H)
    try{
      const state=unit.draw(tab==='motion'?mode:null,phase,tab==='paint'||(tab==='motion'&&showParts),caps)
      grid.visible=tab==='motion'
      if(state){
        grid.scale.z=rig.stride>0?rig.stride*4:1
        grid.position.z=-(state.advance||0)
      }
      renderer.render(scene,camera)
    }catch(error){paused=true;text('status',error.message);return}
    if(tab==='pins')overlayPins()
    if(drag?.paint)ring(drag.x,drag.y,+$('radius').value,'white','#ffffff29')
  }
  buttons('tabs',b=>b.onclick=()=>{
    tab=b.dataset.tab;pick=false;active($('pick'),false)
    az=tab==='motion'?-38:0
    resetView();refresh(false);resize()
  })
  buttons('angles',b=>b.onclick=()=>{az=+b.dataset.az;resetView();refresh(false)})
  buttons('modes',b=>b.onclick=()=>{mode=b.dataset.m;phase=0;paused=false;refresh(false)})
  $('plus').onclick=()=>{zoom=Math.min(3.6,zoom*1.25);dirty=true}
  $('minus').onclick=()=>{zoom=Math.max(.68,zoom/1.25);if(zoom<=1)aim=center;dirty=true}
  $('pause').onclick=()=>{paused=!paused;refresh(false)}
  $('peak').onclick=()=>{paused=true;phase=modes[mode].peak;refresh(false)}
  $('speed').onclick=()=>{speed=speed===1?.5:speed===.5?.25:1;refresh(false)}
  $('parts').onclick=()=>{showParts=!showParts;refresh(false)}
  $('joint').onclick=()=>{caps=!caps;refresh(false)}
  $('seek').oninput=e=>{paused=true;phase=e.target.value/1000;refresh(false)}
  $('focus').onclick=()=>{
    if(aim!==center)resetView()
    else{aim=new T.Vector3(...rig.pins[$('pivot').value]);zoom=2.25}
    dirty=true
  }
  $('pivot').onchange=()=>{if(aim!==center)aim.fromArray(rig.pins[$('pivot').value]);refresh(false)}
  $('brush').onchange=()=>{selectPart(+$('brush').value);refresh(false)}
  $('pick').onclick=()=>{pick=!pick;active($('pick'),pick)}
  $('radius').oninput=e=>text('px',e.target.value+' px')
  $('deploy').onclick=()=>send('battle',{...compact(rig,current),packed,texture,angles,rear:data.rear,manual:new Set(edits.overrides.keys())})
  $('undo').onclick=()=>{edits.undo();refresh()}
  $('reset').onclick=()=>{edits.reset();resetView();refresh()}
  const pointer=e=>{const r=overlay.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
  function stamp(x,y){
    brush.stamp(x,y,+$('radius').value,i=>{
      if(drag.paint.has(i))return
      drag.paint.add(i)
      unit.colorFace(i,drag.target)
    })
    dirty=true
  }
  overlay.onpointerdown=e=>{
    if(drag||e.button!==0)return
    const [x,y]=pointer(e)
    view()
    overlay.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x,y,az,el}
    if(tab==='pins'){
      const p=points(),dist=k=>Math.hypot(x-p[k][0],y-p[k][1])
      const chosen=$('pivot').value
      const key=dist(chosen)<13?chosen:pins.slice().sort((a,b)=>dist(a)-dist(b))[0]
      if(dist(key)<21){
        $('pivot').value=key
        drag.key=key;drag.start=drag.next=rig.pins[key]
        refresh(false)
      }
    }else if(tab==='paint'){
      view();brush.sample(camera,W,H)
      const h=brush.face(x,y)
      if(h>=0&&pick){selectPart(current[h]);drag=null;refresh(false);return}
      if(h>=0){
        drag.paint=new Set();drag.target=+$('brush').value
        stamp(x,y)
      }
    }
  }
  overlay.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return
    const [x,y]=pointer(e),dx=x-drag.x,dy=y-drag.y
    if(drag.key){
      const scale=(camera.top-camera.bottom)/H
      const offset=new T.Vector3(dx*scale,-dy*scale,0).applyQuaternion(camera.quaternion)
      if(offset.length()>height*.25)offset.setLength(height*.25)
      drag.next=offset.add(new T.Vector3(...drag.start)).toArray()
    }else if(drag.paint){
      const steps=Math.min(64,Math.ceil(2*Math.hypot(dx,dy)/+$('radius').value))
      for(let i=1;i<=steps;i++)stamp(drag.x+dx*i/steps,drag.y+dy*i/steps)
      drag.x=x;drag.y=y
    }else{
      az=drag.az-dx*.55;el=clamp(drag.el+dy*.4,-65,75)
      buttons('angles',b=>active(b,false))
    }
    dirty=true
  }
  overlay.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return
    overlay.onpointermove(e)
    const d=drag;drag=null
    if(d.key){
      const next={...edits.pins,[d.key]:d.next}
      const ok=['R','L'].every(s=>[['arm','fore','hand'],['thigh','shin','foot']].every(([a,b,c])=>
        next[a+s][1]>next[b+s][1]&&next[b+s][1]>next[c+s][1]))
      if(!ok){text('status','관절 순서를 확인하세요. 이동을 취소했습니다.');dirty=true;return}
      edits.move(d.key,d.next)
    }
    if(d.paint){
      near??=weld(packed.subarray(0,current.length*9)).near
      for(const i of specks(near,i=>d.paint.has(i)||current[i]===d.target,d.paint))d.paint.add(i)
      edits.paint(d.paint,d.target,auto)
    }
    refresh(!!(d.key||d.paint))
  }
  overlay.onlostpointercapture=overlay.onpointercancel=e=>{
    if(drag?.id!==e.pointerId)return
    drag=null;refresh()
  }
  new ResizeObserver(resize).observe(overlay)
  selectPart(+$('brush').value)
  resize();refresh();requestAnimationFrame(frame)
}

const supplied=JSON.parse($('payload').textContent)
if(supplied.mesh||supplied.arrays)review(supplied).catch(e=>text('status',e.message))
else if(hosted){
  $('flow').hidden=false
  document.querySelector('[data-tab=photo]').hidden=true
  $('deploy').disabled=true
  $('back').onclick=()=>send('back')
  receive(()=>window.parent,(type,data)=>{
    if(type==='review')review(data).catch(e=>text('status',e.message))
  })
  send('ready')
}else text('status','자동 복원 결과가 필요합니다.')
