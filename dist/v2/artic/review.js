import * as T from '../../t.js'
import {classify} from './fit.js'
import {journal} from './edits.js'
import {mend} from './mend.js'
import {surfaceBrush,specks} from './brush.js'
import {areas,connected,inside,mirror,opposite,tidy} from './areas.js'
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
// 나란한 두 칸에 오른쪽과 왼쪽이 짝을 이루도록 놓는다.
const order=['head','chest','pack','root',...['guard','arm','fore','hand','wing','skirt','thigh','shin','foot'].flatMap(k=>[k+'R',k+'L'])]
const hints={
  brush:'문질러 칠하세요. 두 손가락으로 확대하고 옮깁니다. 빈 곳을 끌면 돌아갑니다.',
  lasso:'칠할 곳을 선으로 둘러싸세요. 손을 떼면 안쪽이 모두 칠해집니다.',
  fill:'누른 덩어리 전체가 고른 파츠로 바뀝니다.',
  erase:'직접 칠한 곳을 문지르면 자동으로 나눈 파츠로 돌아갑니다.',
  pick:'기체를 눌러 칠할 파츠를 고르세요.',
  hide:'누른 파츠를 잠시 숨깁니다. 뒤에 가려진 곳을 칠할 때 쓰세요.',
  turn:'끌어서 기체를 돌리세요. 크게 확대해 빈 곳이 없을 때 편합니다.'
}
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
  let showParts=false,caps=true,drag=null,W,H,ratio,dirty=true
  let near,auto=labels,current=labels.slice(),triangles,aim=center
  let tool='brush',before='brush',selected=0,twin=false,keepIn=false,only=false,clear=.4,stale=true,shape='',flips,sizes,asked=0,preview=0
  const hidden=new Set(),touches=new Map()
  let pinch=null
  let last=performance.now()
  // 다리 없는 기체의 다리 관절은 계산에만 쓴다.
  const shown=k=>!rig.anatomy?.skirt||!/^(thigh|shin|foot|skirt)/.test(k),pins=Object.keys(rig.pins).filter(shown)
  for(const k of pins)$('pivot').add(new Option(title(k,true),k))
  // 다리 없는 기체에는 다리 파츠를 내놓지 않는다.
  const chips=new Map(order.filter(k=>keys.includes(k)&&shown(k)).map(k=>{
    const b=document.createElement('button'),dot=document.createElement('i'),i=keys.indexOf(k)
    b.append(dot,title(k));b.style.setProperty('--c','#'+unit.palette[i].getHexString())
    b.onclick=()=>{selectPart(i);if(!['brush','lasso','fill'].includes(tool))useTool('brush');refresh(false)}
    $('chips').append(b)
    return [i,b]
  }))
  $('pivot').value=shown('shinR')?'shinR':'chest'
  function selectPart(i){
    selected=i
    if(hidden.delete(i))repaint()
    for(const [id,b] of chips)active(b,id===i)
    const b=chips.get(i),box=$('chips')
    if(b&&box.scrollWidth>box.clientWidth)box.scrollLeft=b.offsetLeft-box.offsetLeft-(box.clientWidth-b.offsetWidth)/2
    if(only)repaint()
  }
  function useTool(next){
    // 색을 집은 뒤에는 칠하던 도구로 돌아간다.
    if(/^(brush|lasso|fill)$/.test(next))before=next
    tool=next
    buttons('tools',b=>active(b,b.dataset.tool===tool))
    text('hint',hints[tool])
    $('size').hidden=tool!=='brush'&&tool!=='erase'
    dirty=true
  }
  // 면의 색과 숨긴 파츠만 다시 그린다. 동작에 쓸 조각은 동작 보기를 열 때 자른다.
  function repaint(){
    unit.paint(current,only?selected:null)
    let index=null,faces=null
    if(hidden.size){
      faces=new Set();index=[]
      current.forEach((part,f)=>{if(hidden.has(part))faces.add(f);else index.push(3*f,3*f+1,3*f+2)})
    }
    unit.bind.geometry.setIndex(index)
    brush.hide(index,faces)
    $('showAll').hidden=!hidden.size
    dirty=true
  }
  function resetView(){
    el=tab==='motion'?6:0
    // 칠하다가 보는 방향만 바꾸면 확대한 곳을 지킨다.
    if(tab!=='paint'){aim=center;zoom=1}
  }
  function refresh(rebind=true){
    if(rebind){
      // 옮긴 핀에 맞춰 팔 영역과 걸음도 다시 정한다. 칠하기만 했으면 자동값은 그대로다.
      const now=JSON.stringify(edits.pins)
      if(now!==shape){
        shape=now
        Object.assign(rig,mend(packed,base,edits.pins))
        auto=classify(packed,rig)
      }
      current=auto.slice()
      for(const [id,group] of edits.overrides)current[id]=group
      stale=true
      repaint()
      const count=edits.counts(auto)
      text('count','관절 '+count.pins+'개 · 파츠 '+count.parts+'개')
      text('details','브러시 '+count.strokes+'회 · 수정한 면 '+count.faces.toLocaleString()+'개')
      $('undo').disabled=$('reset').disabled=!count.canUndo
      $('redo').disabled=!edits.canRedo
      const used=new Set(current)
      for(const [i,b] of chips)b.classList.toggle('none',!used.has(i))
    }
    const moving=tab==='motion'
    if(moving&&stale){triangles=unit.rebuild(current,edits.overrides);stale=false}
    $('history').hidden=moving||tab==='photo'
    active($('mirror'),twin);active($('guard'),keepIn);active($('only'),only)
    $('motion').hidden=!moving
    $('edit').hidden=moving
    for(const id of ['pins','paint'])$(id).hidden=id!==tab
    document.body.classList.toggle('painting',tab==='paint')
    $('work').hidden=tab==='photo';$('photo').hidden=tab!=='photo'
    buttons('tabs',b=>active(b,b.dataset.tab===tab))
    buttons('modes',b=>active(b,b.dataset.m===mode))
    buttons('angles',b=>active(b,Number(b.dataset.az)===az))
    text('pause',paused?'재생':'정지')
    active($('joint'),caps);active($('parts'),showParts)
    text('speed',speed+'×')
    text('label',moving?modes[mode].label+'   /   '+(caps?triangles:unit.exteriorCount()).toLocaleString()+' 면':
      tab==='pins'?title($('pivot').value,true):title(keys[selected]))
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
  // 고칠 때는 큰 날개 끝까지 화면에 들어오게 한다.
  const reach=[0,0]
  for(let i=0;i<current.length*9;i+=3){
    reach[0]=Math.max(reach[0],Math.abs(packed[i]));reach[1]=Math.max(reach[1],Math.abs(packed[i+2]))
  }
  const wide=()=>{
    if(tab==='motion')return mode==='kick'?.59:.355
    const a=az*Math.PI/180
    return Math.max(.355,1.05*Math.hypot(reach[0]*Math.cos(a),reach[1]*Math.sin(a))/height)
  }
  const extent=()=>Math.max(.594,wide()*H/W)*height/zoom
  const limit=()=>tab==='motion'?3.6:14
  function view(){
    const a=az*Math.PI/180,e=el*Math.PI/180
    camera.position.set(Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e)).multiplyScalar(4*height).add(aim)
    camera.lookAt(aim);camera.updateMatrixWorld()
    const size=extent()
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
  // 손가락에 가린 자리를 반대쪽 위에 크게 보여 준다.
  function loupe(x,y,r){
    const R=Math.min(58,W*.17),k=2.4,left=x>W/2||y>H*.55,cx=left?R+12:W-R-62,cy=R+12
    ctx.save()
    ctx.beginPath();ctx.arc(cx,cy,R,0,Math.PI*2);ctx.fillStyle='#182733';ctx.fill();ctx.clip()
    ctx.drawImage($('webgl'),(x-R/k)*ratio,(y-R/k)*ratio,2*R/k*ratio,2*R/k*ratio,cx-R,cy-R,2*R,2*R)
    if(r*k<R)ring(cx,cy,r*k,'white')
    else ring(cx,cy,2,'white','white')
    ctx.restore()
    ring(cx,cy,R,'#6ce8c7')
  }
  function line(points){
    ctx.beginPath();points.forEach(p=>ctx.lineTo(...p));ctx.closePath()
    ctx.fillStyle='#6ce8c733';ctx.fill()
    for(const [width,color] of [[5,'#071824c7'],[2,'#ffffff']]){ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()}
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
      const state=unit.draw(tab==='motion'?mode:null,phase,tab==='paint'||(tab==='motion'&&showParts),caps,tab==='paint'?clear:1)
      grid.visible=tab==='motion'
      if(state){
        grid.scale.z=rig.stride>0?rig.stride*4:1
        grid.position.z=-(state.advance||0)
      }
      renderer.render(scene,camera)
    }catch(error){paused=true;text('status',error.message);return}
    if(tab==='pins')overlayPins()
    const r=+$('radius').value
    if(drag?.touch&&(drag.paint||drag.loop||drag.pick))loupe(drag.x,drag.y,drag.paint?r:0)
    if(drag?.paint)ring(drag.x,drag.y,r,'white','#ffffff29')
    else if(drag?.loop)line(drag.loop)
    else if(preview>now){ring(W/2,H/2,r,'white','#ffffff29');dirty=true}
  }
  buttons('tabs',b=>b.onclick=()=>{
    tab=b.dataset.tab
    az=tab==='motion'?-38:0
    aim=center;zoom=1
    resetView();refresh(false);resize()
  })
  buttons('angles',b=>b.onclick=()=>{az=+b.dataset.az;resetView();refresh(false)})
  buttons('modes',b=>b.onclick=()=>{mode=b.dataset.m;phase=0;paused=false;refresh(false)})
  $('plus').onclick=()=>{zoom=Math.min(limit(),zoom*1.4);dirty=true}
  $('minus').onclick=()=>{zoom=Math.max(.68,zoom/1.4);if(zoom<=1)aim=center;dirty=true}
  $('whole').onclick=()=>{aim=center;zoom=1;dirty=true}
  $('pause').onclick=()=>{paused=!paused;refresh(false)}
  $('peak').onclick=()=>{paused=true;phase=modes[mode].peak;refresh(false)}
  $('speed').onclick=()=>{speed=speed===1?.5:speed===.5?.25:1;refresh(false)}
  $('parts').onclick=()=>{showParts=!showParts;refresh(false)}
  $('joint').onclick=()=>{caps=!caps;refresh(false)}
  $('seek').oninput=e=>{paused=true;phase=e.target.value/1000;refresh(false)}
  $('focus').onclick=()=>{
    if(aim!==center){aim=center;zoom=1;resetView()}
    else{aim=new T.Vector3(...rig.pins[$('pivot').value]);zoom=2.25}
    dirty=true
  }
  $('pivot').onchange=()=>{if(aim!==center)aim.fromArray(rig.pins[$('pivot').value]);refresh(false)}
  buttons('tools',b=>b.onclick=()=>useTool(b.dataset.tool))
  $('radius').oninput=e=>{text('px',e.target.value+' px');preview=performance.now()+700;dirty=true}
  $('solid').oninput=e=>{clear=1-e.target.value/100;dirty=true}
  $('mirror').onclick=()=>{twin=!twin;refresh(false)}
  $('guard').onclick=()=>{keepIn=!keepIn;refresh(false)}
  $('only').onclick=()=>{only=!only;repaint();refresh(false)}
  $('showAll').onclick=()=>{hidden.clear();repaint()}
  const links=()=>near??=weld(packed.subarray(0,current.length*9)).near
  $('tidy').onclick=()=>{
    sizes??=areas(packed.subarray(0,current.length*9))
    const {entries,count}=tidy(links(),current,sizes,f=>edits.overrides.has(f))
    if(count)edits.assign(entries,auto)
    refresh(!!count)
    text('hint',count?'떨어진 자투리 '+count+'곳을 이웃 파츠에 붙였습니다.':'정리할 자투리가 없습니다.')
  }
  $('deploy').onclick=()=>send('battle',{...compact(rig,current),packed,texture,angles,rear:data.rear,manual:new Set(edits.overrides.keys())})
  $('undo').onclick=()=>{if(!drag&&edits.undo())refresh()}
  $('redo').onclick=()=>{if(!drag&&edits.redo())refresh()}
  const unask=()=>{clearTimeout(asked);asked=0;text('reset','자동값 복원')}
  $('reset').onclick=()=>{
    // 고친 것이 모두 사라지므로 한 번 더 묻는다.
    if(!asked){asked=setTimeout(unask,3500);return text('reset','한 번 더 누르면 모두 지웁니다')}
    unask();edits.reset();resetView();refresh()
  }
  window.addEventListener('keydown',e=>{
    if(tab!=='pins'&&tab!=='paint')return
    const k=e.key.toLowerCase(),step={'[':-2,']':2}[k]
    if((e.ctrlKey||e.metaKey)&&(k==='z'||k==='y')){e.preventDefault();$(k==='y'||e.shiftKey?'redo':'undo').click()}
    else if(step&&tab==='paint'){$('radius').value=+$('radius').value+step;$('radius').oninput({target:$('radius')})}
  })
  const pointer=e=>{const r=overlay.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
  function stamp(x,y){
    brush.stamp(x,y,+$('radius').value,mark)
    dirty=true
  }
  const goal=f=>drag.erase?auto[f]:selected
  function mark(f){
    if(drag.paint.has(f)||keepIn&&current[f]!==drag.from)return
    drag.paint.add(f)
    unit.colorFace(f,goal(f))
  }
  // 칠한 면과 좌우 함께 칠할 반대쪽 면을 한 번의 수정으로 남긴다.
  function commit(faces,erase,from){
    const out=new Map()
    for(const f of faces)out.set(f,erase?auto[f]:selected)
    if(twin){
      flips??=mirror(packed.subarray(0,current.length*9),packed.subarray(current.length*9,current.length*18),rig.pins.root[0],height)
      const part=opposite(keys,selected),own=opposite(keys,from)
      for(let f=0;f<flips.length;f++)if(!out.has(f)&&faces.has(flips[f])&&!hidden.has(current[f])&&!(keepIn&&current[f]!==own))
        out.set(f,erase?auto[f]:part)
    }
    return edits.assign(out,auto)
  }
  function peek(x,y){
    const f=brush.face(x,y)
    if(f>=0&&current[f]!==selected)selectPart(current[f])
    if(f>=0)text('label',title(keys[selected]))
  }
  // 두 손가락으로 벌리고 옮긴다. 시작할 때 손가락 사이에 있던 곳이 계속 그 사이에 있다.
  const span=()=>{const [a,b]=[...touches.values()];return {x:(a[0]+b[0])/2-W/2,y:(a[1]+b[1])/2-H/2,d:Math.max(20,Math.hypot(a[0]-b[0],a[1]-b[1]))}}
  function slide(from,to,start){
    const a=2*start.extent/H,b=2*extent()/H
    const by=new T.Vector3(from.x*a-to.x*b,to.y*b-from.y*a,0).applyQuaternion(camera.quaternion)
    aim=start.aim.clone().add(by)
    const off=aim.clone().sub(center)
    if(off.length()>.8*height)aim=off.setLength(.8*height).add(center)
  }
  function startPinch(){
    if(drag){const painted=drag.paint;drag=null;if(painted)repaint();refresh(false)}
    view()
    pinch={...span(),zoom,extent:extent(),aim:aim.clone()}
  }
  overlay.addEventListener('wheel',e=>{
    e.preventDefault()
    if(drag)return
    const [x,y]=pointer(e),at={x:x-W/2,y:y-H/2},start={extent:extent(),aim:aim.clone()}
    view()
    zoom=clamp(zoom*Math.exp(-e.deltaY*.0015),.68,limit())
    if(zoom<=1)aim=center
    else slide(at,at,start)
    dirty=true
  },{passive:false})
  overlay.oncontextmenu=e=>e.preventDefault()
  overlay.onpointerdown=e=>{
    const [x,y]=pointer(e)
    if(e.pointerType==='touch'){
      touches.set(e.pointerId,[x,y])
      overlay.setPointerCapture(e.pointerId)
      if(touches.size===2)return startPinch()
    }
    // 마우스 오른쪽 단추로는 어떤 도구에서든 돌린다.
    if(drag||pinch||touches.size>2||e.button!==0&&e.button!==2)return
    view()
    overlay.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x,y,az,el,touch:e.pointerType!=='mouse'}
    if(e.button===2)return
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
      if(tool==='turn')return
      brush.sample(camera,W,H)
      const h=brush.face(x,y)
      if(tool==='lasso'){drag.loop=[[x,y]];drag.from=h<0?-1:current[h];return}
      if(h<0)return
      drag.from=current[h]
      if(tool==='pick'){drag.pick=true;peek(x,y)}
      else if(tool==='fill'||tool==='hide')drag.tap=h
      else{drag.paint=new Set();drag.erase=tool==='erase';stamp(x,y)}
      dirty=true
    }
  }
  overlay.onpointermove=e=>{
    const [x,y]=pointer(e)
    if(touches.has(e.pointerId))touches.set(e.pointerId,[x,y])
    if(pinch&&touches.size===2){
      const now=span()
      zoom=clamp(pinch.zoom*now.d/pinch.d,.68,limit())
      slide(pinch,now,pinch)
      dirty=true
      return
    }
    if(drag?.id!==e.pointerId)return
    const dx=x-drag.x,dy=y-drag.y
    if(drag.key){
      const scale=(camera.top-camera.bottom)/H
      const offset=new T.Vector3(dx*scale,-dy*scale,0).applyQuaternion(camera.quaternion)
      if(offset.length()>height*.25)offset.setLength(height*.25)
      drag.next=offset.add(new T.Vector3(...drag.start)).toArray()
    }else if(drag.paint){
      const steps=Math.min(64,Math.ceil(2*Math.hypot(dx,dy)/+$('radius').value))
      for(let i=1;i<=steps;i++)stamp(drag.x+dx*i/steps,drag.y+dy*i/steps)
      drag.x=x;drag.y=y
    }else if(drag.loop){
      if(Math.hypot(dx,dy)>3){drag.loop.push([x,y]);drag.x=x;drag.y=y}
    }else if(drag.pick){
      drag.x=x;drag.y=y;peek(x,y)
    }else if(drag.tap!==undefined&&Math.hypot(dx,dy)<9){
      // 살짝 흔들린 것은 누른 것으로 본다.
    }else{
      drag.tap=undefined
      az=drag.az-dx*.55;el=clamp(drag.el+dy*.4,-65,75)
      buttons('angles',b=>active(b,false))
    }
    dirty=true
  }
  const lift=e=>{
    touches.delete(e.pointerId)
    if(pinch&&touches.size<2){
      pinch=null
      if(zoom<=1)aim=center
      dirty=true
    }
  }
  overlay.onpointerup=e=>{
    if(pinch)return lift(e)
    lift(e)
    if(drag?.id!==e.pointerId)return
    overlay.onpointermove(e)
    const d=drag;drag=null
    let changed=!!d.key
    if(d.key){
      const next={...edits.pins,[d.key]:d.next}
      const ok=['R','L'].every(s=>[['arm','fore','hand'],['thigh','shin','foot']].every(([a,b,c])=>
        next[a+s][1]>next[b+s][1]&&next[b+s][1]>next[c+s][1]))
      if(!ok){text('status','관절 순서를 확인하세요. 이동을 취소했습니다.');dirty=true;return}
      edits.move(d.key,d.next)
    }
    if(d.pick)useTool(before)
    if(d.tap!==undefined){
      if(tool==='hide'){hidden.add(d.from);repaint()}
      else changed=commit(new Set(connected(links(),current,d.tap)),false,d.from)
    }
    if(d.loop?.length>2){
      // 좁은 선은 칠하지 않는다. 가장자리에 걸친 면은 중심이 안에 있을 때만 칠한다.
      const xs=d.loop.map(p=>p[0]),ys=d.loop.map(p=>p[1]),faces=new Set()
      brush.area([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],inside(d.loop),f=>{
        if(!keepIn||d.from<0||current[f]===d.from)faces.add(f)
      })
      changed=commit(faces,false,d.from<0?selected:d.from)
    }
    if(d.paint){
      const done=f=>d.paint.has(f)||(d.erase?!edits.overrides.has(f):current[f]===selected)||keepIn&&current[f]!==d.from
      for(const f of specks(links(),done,d.paint))d.paint.add(f)
      changed=commit(d.paint,d.erase,d.from)
      if(!changed)repaint()
    }
    refresh(changed)
  }
  overlay.onlostpointercapture=overlay.onpointercancel=e=>{
    lift(e)
    if(drag?.id!==e.pointerId)return
    drag=null;repaint();refresh(false)
  }
  new ResizeObserver(resize).observe(overlay)
  selectPart(keys.indexOf($('pivot').value));useTool('brush')
  resize();refresh();requestAnimationFrame(frame)
}

const supplied=JSON.parse($('payload').textContent)
if(supplied.mesh||supplied.arrays)review(supplied).catch(e=>text('status',e.message))
else if(hosted){
  $('flow').hidden=false
  document.body.classList.add('hosted')
  document.querySelector('[data-tab=photo]').hidden=true
  $('deploy').disabled=true
  $('back').onclick=()=>send('back')
  receive(()=>window.parent,(type,data)=>{
    if(type==='review')review(data).catch(e=>text('status',e.message))
  })
  send('ready')
}else text('status','자동 복원 결과가 필요합니다.')
