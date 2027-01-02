// 의심스러운 관절만 하나씩 크게 보여 주고 맞는지 묻는다. 저장한 로봇은 고칠 관절을 골라서 연다.
// 한 손가락으로 누르기만 하면 되도록 정면에서만 묻고, 깊이와 팔꿈치·무릎은 따라서 맞춘다.
import * as T from '../../t.js'
import {body} from './body.js'
import {corrections} from './correct.js'
import {modes} from '../rig-trial/motion.js'
import {hosted,receive,send} from '../auto/frame.js'

const $=id=>document.getElementById(id)
const text=(id,v)=>$(id).textContent=v
const guide={
  arm:['어깨','팔이 몸통에 붙는 곳'],fore:['팔꿈치','팔이 굽혀지는 곳'],hand:['손목','팔뚝이 끝나고 손이 시작되는 곳'],
  thigh:['골반','다리가 몸에 붙는 곳'],shin:['무릎','다리가 굽혀지는 곳'],foot:['발목','종아리가 끝나고 발이 시작되는 곳'],
  head:['목','머리와 몸통이 이어지는 곳'],chest:['허리','가슴과 골반이 나뉘는 곳']
}
const allKeys=['head','chest',...['R','L'].flatMap(s=>['arm','fore','hand','thigh','shin','foot'].map(k=>k+s))]
const allChains=[['head','chest'],...['R','L'].flatMap(s=>[['arm','fore','hand'],['thigh','shin','foot']].map(c=>c.map(k=>k+s)))]
const info=key=>{
  const s=guide[key]?'':key.at(-1),[name,where]=guide[s?key.slice(0,-1):key]
  // 좌우는 보는 쪽을 함께 적어야 헷갈리지 않는다.
  return {name:(s==='R'?'오른쪽 ':s==='L'?'왼쪽 ':'')+name,side:s==='R'?'화면에서 왼쪽':s==='L'?'화면에서 오른쪽':'',where}
}

async function ask({data,saved,questions}){
  const fix=corrections(data),{base}=fix,{height,ground}=base
  // 다리 없는 기체에는 보이지 않는 다리의 점을 내놓지 않는다.
  const shown=k=>!base.anatomy?.skirt||!/^(thigh|shin|foot)/.test(k),keys=allKeys.filter(shown),chains=allChains.filter(c=>c.every(shown))
  const url=URL.createObjectURL(data.texture),image=new Image()
  image.src=url
  try{await image.decode()}finally{URL.revokeObjectURL(url)}
  const renderer=new T.WebGLRenderer({canvas:$('webgl'),alpha:true,antialias:true})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(),live={...base}
  const sun=new T.DirectionalLight(0xffffff,1.9)
  sun.position.set(-2,4,3)
  scene.add(sun,new T.HemisphereLight(0xdcefff,0x738598,1.8))
  const unit=body(scene,data.packed,live,image,true),overlay=$('overlay'),ctx=overlay.getContext('2d')
  window.addEventListener('pagehide',e=>{if(!e.persisted){unit.dispose();renderer.dispose()}})
  const middle=new T.Vector3(base.pins.root[0],ground+height/2,0),aim=new T.Vector3()
  let list=questions?fix.doubts():[],at=0,pick=null,moving=false,phase=0,mode=0,last=0,drag=null,W=0,H=0,dirty=true,built=null,sure=false
  const marked=new Set(fix.doubts().map(d=>d.key)),total=list.length
  const key=()=>pick??list[at]?.key

  function look(){
    const k=key()
    if(k&&!moving)aim.set(...fix.pins[k]).setZ(0)
    else aim.copy(middle)
  }
  function show(note=''){
    const k=key()
    $('play').hidden=$('detail').hidden=!!k
    $('undo').disabled=!fix.canUndo
    text('note',note)
    text('back',pick?'전체 보기':k?'건너뛰기':'나가기')
    $('ok').disabled=false
    if(k){
      const {name,side,where}=info(k),last=(name.charCodeAt(name.length-1)-44032)%28>0,moved=fix.pins[k].some((v,i)=>v!==base.pins[k][i])
      text('count',pick?'':`확인할 곳 ${at+1} / ${total} · ${list[at].why}`)
      text('title',moved?`${name}${last?'을':'를'} 여기로 옮겼습니다`:`노란 점이 ${name}${last?'이':'가'} 맞나요?`)
      text('hint',`${where}${side?' ('+side+')':''}입니다. 다르면 맞는 자리를 누르세요.`)
      text('ok',moved?'여기로 하기':'맞아요')
    }else{
      text('count','')
      text('title',moving?'움직임을 확인하세요':'고칠 관절의 점을 누르세요')
      text('hint',moving?'팔과 다리가 이상하게 잘리면 그 관절을 고치세요.':marked.size?'노란 점은 자동으로 정한 자리가 의심스러운 곳입니다.':'')
      text('play',moving?'멈추고 고치기':'움직여 보기')
      text('ok',saved?'저장':'전투 시작')
    }
    dirty=true
  }
  function motion(on){
    moving=on
    if(on&&built!==fix.pins){
      const {rig,labels}=fix.result()
      Object.assign(live,rig)
      unit.rebuild(labels,fix.painted)
      built=fix.pins
    }
    phase=mode=0
    look();show()
  }
  function next(){
    const k=key()
    fix.confirm(k);marked.delete(k)
    if(pick)pick=null
    else at++
    look()
    // 마지막 답까지 끝나면 고친 모습으로 움직여 보인다.
    if(!key()&&!saved)motion(true)
    else show()
  }
  function finish(){
    const out=fix.output()
    if(!out)return show('이 자리로는 걸을 수 없습니다. 되돌리거나 다리 관절을 다시 확인하세요.')
    $('ok').disabled=true
    send('done',out)
  }
  $('ok').onclick=()=>key()?next():finish()
  $('undo').onclick=()=>{fix.undo();if(moving)motion(true);else{look();show()}}
  $('play').onclick=()=>motion(!moving)
  $('detail').onclick=()=>{
    const out=fix.output()
    if(out)send('detail',out)
    else show('이 자리로는 걸을 수 없습니다. 먼저 되돌리세요.')
  }
  $('back').onclick=()=>{
    if(pick){pick=null;look();return show()}
    // 남은 질문을 건너뛰면 지금까지 고친 대로 전투를 시작한다.
    if(key())return fix.output()?finish():send('back')
    if(fix.changed()&&!sure){sure=true;return show('고친 내용을 버리려면 한 번 더 누르세요.')}
    send('back')
  }

  function view(){
    const k=!moving&&key(),wide=W>H*1.3&&H<480
    // 위아래의 글과 단추에 가리지 않는 가운데에 기체를 둔다.
    const top=wide?0:$('top').offsetHeight,bottom=wide?0:$('bottom').offsetHeight,room=Math.max(80,H-top-bottom),across=wide?W*.36:W
    const size=k?Math.max(.27*height,.2*height*room/across):Math.max(.53*height,(moving?.5:.42)*height*room/across)
    const scale=2*size/room
    camera.top=scale*H/2;camera.bottom=-camera.top;camera.right=scale*W/2;camera.left=-camera.right
    camera.near=.01*height;camera.far=10*height
    const angle=moving?-38*Math.PI/180:0,shift=(top-bottom)/2*scale
    camera.position.set(aim.x+4*height*Math.sin(angle),aim.y+shift,4*height*Math.cos(angle))
    camera.lookAt(aim.x,aim.y+shift,0)
    camera.updateMatrixWorld();camera.updateProjectionMatrix()
    return scale
  }
  const spot=k=>{
    const p=new T.Vector3(...(drag?.pins??fix.pins)[k]).project(camera)
    return [(p.x+1)*W/2,(1-p.y)*H/2]
  }
  function dot([x,y],r,color){
    ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fillStyle=color;ctx.fill()
    ctx.lineWidth=3;ctx.strokeStyle='#10202b';ctx.stroke()
  }
  function marks(){
    const k=key()
    for(const chain of chains){
      if(k&&!chain.includes(k))continue
      for(const [width,color] of [[7,'#071824b0'],[3,'#ffffffd0']]){
        ctx.beginPath();chain.forEach((c,i)=>ctx[i?'lineTo':'moveTo'](...spot(c)))
        ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
      }
      for(const c of chain)if(c!==k)dot(spot(c),k?6:9,!k&&marked.has(c)?'#ffbf47':k?'#dfe9ef':'#6ce8c7')
    }
    if(k){
      const p=spot(k)
      ctx.beginPath();ctx.arc(...p,24,0,7);ctx.lineWidth=7;ctx.strokeStyle='#071824b0';ctx.stroke()
      ctx.lineWidth=3;ctx.strokeStyle='#ffbf47';ctx.stroke()
      dot(p,7,'#ffbf47')
    }
  }
  function frame(now){
    requestAnimationFrame(frame)
    const dt=Math.min(.1,(now-last)/1000);last=now
    if(moving){
      const names=['walk','punch']
      phase+=dt/modes[names[mode]].period*.8
      // 걷기 두 번, 주먹 두 번을 번갈아 보인다.
      if(phase>=2){phase=0;mode=1-mode}
      dirty=true
    }
    if(!dirty||!W||!H)return
    dirty=false
    view()
    ctx.clearRect(0,0,W,H)
    unit.draw(moving?['walk','punch'][mode]:null,phase%1,false,true)
    renderer.render(scene,camera)
    if(!moving)marks()
  }
  const pointer=e=>{const r=overlay.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
  overlay.onpointerdown=e=>{
    if(drag||e.button||moving)return
    const [x,y]=pointer(e),k=key(),scale=view()
    drag={id:e.pointerId,x,y,aim:aim.clone(),scale,far:0}
    overlay.setPointerCapture(e.pointerId)
    // 점을 잡으면 점이, 다른 곳을 끌면 화면이 움직인다.
    if(k&&Math.hypot(x-spot(k)[0],y-spot(k)[1])<30)drag.grab=fix.pins[k]
  }
  overlay.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return
    const [x,y]=pointer(e),dx=(x-drag.x)*drag.scale,dy=(drag.y-y)*drag.scale
    drag.far=Math.max(drag.far,Math.hypot(x-drag.x,y-drag.y))
    if(drag.far<8)return
    if(drag.grab)drag.pins={...fix.pins,[key()]:[drag.grab[0]+dx,drag.grab[1]+dy,drag.grab[2]]}
    else if(key()){
      aim.x=drag.aim.x-dx
      aim.y=Math.min(ground+height,Math.max(ground,drag.aim.y-dy))
    }
    dirty=true
  }
  overlay.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return
    const d=drag,k=key(),[x,y]=pointer(e)
    drag=null;sure=false;dirty=true
    if(!k){
      if(d.far>12)return
      const near=keys.map(c=>[c,Math.hypot(x-spot(c)[0],y-spot(c)[1])]).sort((a,b)=>a[1]-b[1])[0]
      if(near[1]<34){pick=near[0];look();show()}
      return
    }
    let to
    if(d.pins)to=d.pins[k]
    else if(d.far<8&&!d.grab){
      const p=new T.Vector3(2*x/W-1,1-2*y/H,0).unproject(camera)
      to=[p.x,p.y]
    }else return
    if(fix.move(k,to))show()
    else show('어깨·팔꿈치·손목, 골반·무릎·발목은 위에서 아래 순서여야 합니다.')
  }
  overlay.onpointercancel=overlay.onlostpointercapture=e=>{if(drag?.id===e.pointerId){drag=null;dirty=true}}
  new ResizeObserver(()=>{
    W=overlay.clientWidth;H=overlay.clientHeight
    const ratio=Math.min(2,devicePixelRatio||1)
    renderer.setPixelRatio(ratio);renderer.setSize(W,H,false)
    overlay.width=W*ratio;overlay.height=H*ratio
    ctx.setTransform(ratio,0,0,ratio,0,0)
    dirty=true
  }).observe(overlay)
  look();show();requestAnimationFrame(frame)
}

if(hosted){
  $('back').onclick=()=>send('back')
  receive(()=>window.parent,(type,data)=>{
    if(type==='ask')ask(data).catch(e=>{text('title','로봇을 열지 못했습니다');text('note',e.message)})
  })
  send('ready')
}else text('title','내 로봇 화면에서 열어 주세요')
