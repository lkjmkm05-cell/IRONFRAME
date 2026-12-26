const titles = {
  source:'가상 로봇 원본', nine:'9장', more:'17장',
  nineRaw:'9장 · 보정 전', moreRaw:'17장 · 보정 전', part:'17장 + 가슴 템플릿'
}
const variants = {
  final:['source','nine','more','part'],
  raw:['source','nineRaw','moreRaw'],
  steps:['source','moreRaw','more','part']
}

export function viewer(poses) {
  const $ = id=>document.getElementById(id)
  const all = query=>Array.from(document.querySelectorAll(query))
  const number = n=>n.toLocaleString('ko-KR')
  const models = {}, frames = {}
  for (const name in titles) frames[name]=[]
  let variant='final', mode=0, angle=0, scale=1, x=.5, y=.5
  const flags=(query,val)=>all(query).forEach(b=>b.setAttribute('aria-pressed',b.dataset.value===String(val)))

  function transform() {
    const clamp=v=>Math.min(1-.5/scale,Math.max(.5/scale,v))
    x=clamp(x)
    y=clamp(y)
    $('results').classList.toggle('zoom',scale>1)
    $('full').setAttribute('aria-pressed',scale===1)
    $('chest').setAttribute('aria-pressed',scale>1)
    for (const img of all('.frame img')) {
      img.style.transform='translate('+(50-100*scale*x)+'%, '+(50-100*scale*y)+'%) scale('+scale+')'
    }
    $('hint').textContent = mode===2 ? '회색은 일치, 주황은 과잉, 청록은 누락입니다.' :
      scale===1 ? '원하는 위치를 누르면 모든 이미지가 함께 확대됩니다.' : '드래그로 이동하고, 누르면 전체 보기로 돌아갑니다.'
  }
  function pan(frame) {
    let start
    frame.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0) return
      start={x,y,px:e.clientX,py:e.clientY}
      frame.setPointerCapture(e.pointerId)
    }
    frame.onpointermove=e=>{
      if (!e.isPrimary || !start) return
      const u=e.clientX-start.px, v=e.clientY-start.py
      if (Math.hypot(u,v)>4) start.drag=true
      if (start.drag && scale>1) {
        x=start.x-u/(scale*frame.clientWidth)
        y=start.y-v/(scale*frame.clientHeight)
        transform()
      }
    }
    frame.onpointercancel=()=>{start=null}
    frame.onpointerup=e=>{
      if (!start || !e.isPrimary) return
      if (!start.drag) {
        const rect=frame.getBoundingClientRect()
        x=(e.clientX-rect.left)/rect.width
        y=(e.clientY-rect.top)/rect.height
        scale=scale===1 ? 2.6 : 1
        transform()
      }
      start=null
    }
  }
  function show() {
    const pose=poses[angle]
    $('angle').textContent='방위각 '+pose.yaw+'° · 고도 '+pose.elevation+'°'
    flags('#angles button',angle)
    flags('#variants button',variant)
    flags('#modes button',mode)
    $('cards').classList.toggle('three',variant==='raw')
    $('cards').replaceChildren()
    for (const name of variants[variant]) {
      const data=frames[name][angle]
      const fig=document.createElement('figure')
      const original=name==='source'
      const tag=original?'REF':name==='part'?'FIT':name.endsWith('Raw')?'RAW':'QEM'
      fig.innerHTML='<figcaption>'+titles[name]+'<small>'+tag+'</small></figcaption>'+
        '<div class="frame"><img alt="'+titles[name]+'"></div>'+
        '<div class="numbers">'+(original?'평가용 시점':number(models[name].triangles)+'개 면')+
        '<b>'+(original?'REFERENCE':'IoU '+data.metrics.iou.toFixed(4))+'</b></div>'
      fig.querySelector('img').src=data.urls[original && mode===2?1:mode]
      pan(fig.querySelector('.frame'))
      $('cards').append(fig)
    }
    transform()
  }
  function ready() {
    for (const name of ['nineRaw','moreRaw','nine','more','part']) {
      const list=frames[name].map(r=>r.metrics.iou)
      const {triangles,unknown}=models[name]
      const tr=document.createElement('tr')
      for (const val of [titles[name],number(triangles),(list.reduce((a,b)=>a+b,0)/list.length).toFixed(4),
        Math.min(...list).toFixed(4),(unknown*100).toFixed(1)+'%']) {
        const td=document.createElement('td')
        td.textContent=val
        tr.append(td)
      }
      $('stats').append(tr)
    }
    $('note').textContent='가슴 템플릿은 정면 입력에 수동으로 표시한 영역과 색상 표본을 사용합니다. 양쪽 45° 사진으로 추정한 홈 깊이는 '+models.part.depth.toFixed(3)+'입니다. 기체 높이는 2입니다.'
    for (const elevation of [0,35]) {
      const row=document.createElement('div')
      row.className='row'
      row.innerHTML='<div>'+(elevation?'위 대각선 35°':'수평 0°')+'</div>'
      poses.forEach((pose,i)=>{
        if (pose.elevation!==elevation) return
        const b=document.createElement('button')
        b.className='cell'
        b.dataset.value=i
        b.textContent=pose.yaw+'°'
        b.onclick=()=>{angle=i;show()}
        row.append(b)
      })
      $('angles').append(row)
    }
    $('chest').onclick=()=>{scale=2.6; x=.5; y=.34;transform()}
    $('full').onclick=()=>{scale=1;transform()}
    $('next').onclick=()=>{angle=(angle+1)%poses.length;show()}
    $('previous').onclick=()=>{angle=(angle+poses.length-1)%poses.length;show()}
    for (const b of all('#variants button')) b.onclick=()=>{variant=b.dataset.value;show()}
    for (const b of all('#modes button')) b.onclick=()=>{mode=Number(b.dataset.value);show()}
    $('results').hidden=false
    $('loading').hidden=true
    $('modes').hidden=false
    show()
  }
  $('modes').hidden=true
  $('retry').onclick=()=>location.reload()
  return data=>{
    if (data.stage==='frame') {
      const urls=data.urls || data.images.map(blob=>URL.createObjectURL(blob))
      frames[data.name][data.i]={urls,metrics:data.metrics}
    }
    if (data.stage==='model') models[data.name]=data
    if (data.stage==='progress') {
      $('status').textContent=data.label
      document.querySelector('progress').value=data.percent
    }
    if (data.stage==='error') {
      $('status').textContent='실험 중단 · '+data.message
      $('retry').hidden=false
      document.querySelector('progress').hidden=true
    }
    if (data.stage==='done') ready()
  }
}
