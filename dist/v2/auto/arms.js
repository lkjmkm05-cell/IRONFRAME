// 옆 사진에서 찾은 팔의 선을 보여 주고 손가락으로 고치게 한다.
import {stroke,enclose,frame} from '../limb/draw.js'

const $=id=>document.getElementById(id)
const names={R:'오른팔',L:'왼팔'}
const hints={loop:'팔 둘레를 손가락으로 한 바퀴 그리세요. 그린 안쪽만 팔이 됩니다.',add:'빠진 곳을 문지르면 팔에 더합니다.',cut:'팔이 아닌 곳을 문지르면 뺍니다.'}

// arms는 limb/outline.js의 propose가 만든 것에 사진(rgba)과 기체 영역(allow)을 더한 것이다.
// 확인한 팔만 {side,slot,mask}로 돌려준다. 그대로 두기를 고른 팔은 빠진다.
export function askArms(arms){
  const canvas=$('armView'),ctx=canvas.getContext('2d'),events=new AbortController(),{signal}=events
  let at=0,arm,mask,past=[],tool='add',view,photo,layer,stain,line=null,drawn=0,pinch=null,queued=false,W=1,H=1
  const answer=[],touches=new Map()
  let finish
  const done=new Promise(ok=>{finish=ok})
  const close=value=>{events.abort();watch.disconnect();finish(value)}

  function tint(){
    const {width:w,height:h}=arm,p=stain.data
    for(let i=0;i<mask.length;i++){
      const j=4*i,x=i%w,on=mask[i]
      const edge=on&&(!x||x===w-1||i<w||i>=w*(h-1)||!mask[i-1]||!mask[i+1]||!mask[i-w]||!mask[i+w])
      p[j]=on?108:6;p[j+1]=on?232:12;p[j+2]=on?199:18;p[j+3]=edge?255:on?70:arm.allow[i]?120:190
    }
    layer.getContext('2d').putImageData(stain,0,0)
  }
  function paint(){
    queued=false
    if(signal.aborted)return
    const dpr=canvas.width/W
    ctx.setTransform(1,0,0,1,0,0)
    ctx.fillStyle='#0b1620';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.setTransform(dpr*view.scale,0,0,dpr*view.scale,dpr*view.x,dpr*view.y)
    ctx.drawImage(photo,0,0);ctx.drawImage(layer,0,0)
    if(line&&tool==='loop'){
      ctx.beginPath();line.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
      ctx.lineWidth=3/view.scale;ctx.strokeStyle='#ffd58a';ctx.lineJoin='round';ctx.stroke()
    }
  }
  const redraw=()=>{if(!queued){queued=true;requestAnimationFrame(paint)}}
  function buttons(){
    for(const b of $('armTools').querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',b.dataset.tool===tool)
    $('armUndo').disabled=!past.length
    $('armNext').disabled=!mask.includes(1)
  }
  function choose(name){
    tool=name
    $('armHint').textContent=hints[name]
    buttons()
  }
  function keepPast(){past.push(mask.slice());if(past.length>20)past.shift()}
  function show(){
    arm=arms[at];mask=arm.mask.slice();past=[];line=pinch=null;touches.clear()
    const {width:w,height:h}=arm
    photo=document.createElement('canvas');layer=document.createElement('canvas')
    photo.width=layer.width=w;photo.height=layer.height=h
    photo.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(arm.rgba),w,h),0,0)
    stain=new ImageData(w,h)
    $('armTitle').textContent=names[arm.side]+' 선 확인'+(arms.length>1?' ('+(at+1)+'/'+arms.length+')':'')
    $('armNote').textContent=arm.found?'민트색 선이 팔만 감싸는지 보세요. 선 밖은 깎아 냅니다.':'팔을 찾지 못했습니다. 팔 둘레를 직접 그려 주세요.'
    $('armNext').textContent=at<arms.length-1?'다음':'이대로 만들기'
    canvas.setAttribute('role','img')
    canvas.setAttribute('aria-label',arm.slot+'번 사진의 '+names[arm.side])
    choose(arm.found?'add':'loop')
    tint();size()
  }
  function size(){
    const r=canvas.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1)
    if(!r.width||!r.height)return
    W=r.width;H=r.height
    canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr)
    view=frame(arm.box,W,H)
    redraw()
  }
  const spot=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
  const pixel=([x,y])=>[(x-view.x)/view.scale,(y-view.y)/view.scale]
  const span=()=>{const [a,b]=[...touches.values()];return {x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,d:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))}}
  function zoom(from,mid,to,ratio){
    const least=frame([0,0,arm.width,arm.height],W,H,0).scale,scale=Math.max(least,Math.min(12*least,from.scale*ratio)),k=scale/from.scale
    // 사진이 화면 밖으로 사라지지 않게 한다.
    const hold=(v,size,room)=>Math.max(Math.min(room/2,room-size*scale),Math.min(Math.max(room/2,0),v))
    view={scale,x:hold(to.x-(mid.x-from.x)*k,arm.width,W),y:hold(to.y-(mid.y-from.y)*k,arm.height,H)}
    redraw()
  }
  const radius=()=>13/view.scale
  // 두 번째 손가락이 닿으면 확대하려는 것이므로 긋던 것을 무른다.
  function drop(){
    if(line&&drawn&&tool!=='loop'){mask=past.pop();tint()}
    line=null;drawn=0
    buttons();redraw()
  }
  const on=(node,type,f,options)=>node.addEventListener(type,f,{signal,...options})
  on(canvas,'pointerdown',e=>{
    if(e.button)return
    e.preventDefault()
    try{canvas.setPointerCapture(e.pointerId)}catch{}
    touches.set(e.pointerId,spot(e))
    if(touches.size===1){
      line=[pixel(spot(e))];drawn=0
      if(tool==='loop')return
      keepPast();drawn=1
      if(stroke(mask,arm,line,radius(),tool==='add'?1:0))tint()
      redraw()
    }else{
      drop()
      if(touches.size===2)pinch={...span(),view}
    }
  })
  on(canvas,'pointermove',e=>{
    if(!touches.has(e.pointerId))return
    touches.set(e.pointerId,spot(e))
    if(pinch&&touches.size===2){const now=span();return zoom(pinch.view,pinch,now,now.d/pinch.d)}
    if(!line)return
    const next=pixel(spot(e)),last=line.at(-1)
    if(Math.hypot(next[0]-last[0],next[1]-last[1])*view.scale<2)return
    line.push(next)
    if(tool!=='loop'&&stroke(mask,arm,[last,next],radius(),tool==='add'?1:0))tint()
    redraw()
  })
  function lift(e){
    if(!touches.delete(e.pointerId))return
    if(pinch){if(touches.size<2)pinch=null;return}
    if(!line)return
    if(e.type==='pointercancel')return drop()
    if(tool==='loop'){
      const next=enclose(arm,line)
      if(next){keepPast();mask=next;$('armHint').textContent='모자란 곳은 더 칠하기, 넘친 곳은 지우기로 다듬으세요.'}
      else $('armHint').textContent='너무 작게 그렸습니다. 팔 둘레를 한 바퀴 크게 그리세요.'
      tint()
    }
    line=null;drawn=0
    buttons();redraw()
  }
  on(canvas,'pointerup',lift);on(canvas,'pointercancel',lift)
  on(canvas,'wheel',e=>{
    e.preventDefault()
    const [x,y]=spot(e)
    zoom(view,{x,y},{x,y},Math.exp(-e.deltaY*.0015))
  },{passive:false})
  for(const b of $('armTools').querySelectorAll('[data-tool]'))on(b,'click',()=>choose(b.dataset.tool))
  on($('armUndo'),'click',()=>{if(past.length){mask=past.pop();tint();buttons();redraw()}})
  function advance(){
    if(++at<arms.length)show()
    else close(answer)
  }
  on($('armKeep'),'click',advance)
  on($('armNext'),'click',()=>{answer.push({side:arm.side,slot:arm.slot,mask});advance()})
  const watch=new ResizeObserver(()=>size())
  show()
  watch.observe(canvas)
  return {done,stop:()=>close(null)}
}
