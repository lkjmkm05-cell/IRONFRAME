import {slots,place} from '../auto/session.js'
import {dimensions,keys} from '../fit/shape.js'
import {shapeLabels,shapeState,shapeStatus} from '../fit/shape-parts.js'
import {status,fallback,colorStatus} from '../fit/result.js'

const $=id=>document.getElementById(id)

export function photoFlow({show,choose,preview,play}){
  let photos=Array(9).fill(null),index,worker
  const urls=Array(9).fill('')
  const buttons=slots.map((name,i)=>{
    const button=document.createElement('button')
    button.onclick=()=>{index=i;$('photo-single').click()}
    $('photo-slots').append(button)
    return button
  })
  function update(next,ignored=0){
    buttons.forEach((button,i)=>{
      if(photos[i]!==next[i]){
        if(urls[i])URL.revokeObjectURL(urls[i])
        urls[i]=next[i]?URL.createObjectURL(next[i]):''
      }
      button.textContent=(i+1)+' '+slots[i]
      if(urls[i]){
        const img=new Image()
        img.alt=''
        img.src=urls[i]
        button.prepend(img)
      }
    })
    photos=next
    const count=photos.filter(Boolean).length
    $('photo-note').textContent=count+' / 9장'+(ignored?' · '+ignored+'장은 제외했습니다.':'')
    $('measure').disabled=count!==9
  }
  function select(input,at){
    const {photos:next,ignored}=place(photos,[...input.files],at)
    input.value=''
    update(next,ignored)
  }
  function stop(){
    worker?.terminate()
    worker=null
  }
  function edit(){
    stop()
    show('photos')
  }
  function finish(result){
    stop()
    const paint=preview(result)
    $('color-status').textContent=colorStatus(paint)
    $('color-options').hidden=!paint.count
    const shapeOptions=$('shape-options')
    shapeOptions.hidden=!Object.entries(result.shapes??{}).some(([key,shape])=>
      shape.state==='사진 모양'||key!=='weapon'&&shape.state==='없음')
    function chooseShape(photo){
      paint.selectShape(photo)
      $('photo-shape').setAttribute('aria-pressed',String(photo))
      $('base-shape').setAttribute('aria-pressed',String(!photo))
      $('shape-status').textContent=shapeStatus(result.shapes,photo)
      const states=shapeState(result.shapes,photo)
      $('shape-parts').replaceChildren(...Object.entries(shapeLabels).map(([key,label])=>{
        const badge=document.createElement('span')
        badge.textContent=label+' · '+states[key]
        return badge
      }))
    }
    $('photo-shape').onclick=()=>chooseShape(true)
    $('base-shape').onclick=()=>chooseShape(false)
    chooseShape(true)
    const brightness=$('brightness')
    brightness.value=0
    function chooseColor(photo){
      paint.select(photo,Number(brightness.value))
      $('brightness-row').hidden=!paint.count||!photo
      $('photo-color').setAttribute('aria-pressed',String(photo))
      $('base-color').setAttribute('aria-pressed',String(!photo))
    }
    $('photo-color').onclick=()=>chooseColor(true)
    $('base-color').onclick=()=>chooseColor(false)
    brightness.oninput=()=>chooseColor(true)
    chooseColor(true)
    $('fit-status').textContent=status(result)
    $('fit-cause').textContent=result.cause??''
    $('fit-parts').replaceChildren(...keys.map(key=>{
      const row=document.createElement('div')
      const label=document.createElement('dt'),value=document.createElement('dd')
      label.textContent=dimensions[key][0]
      value.textContent=result.reasons[key]?'기본':'맞춤'
      if(result.reasons[key])value.className='basic'
      row.append(label,value)
      return row
    }))
    $('fit-details').scrollTop=0
  }
  function measure(){
    show('fitting')
    $('fit-progress').textContent='사진 9장을 읽고 있습니다.'
    const failed=()=>finish(fallback('사진 처리를 마치지 못했습니다.'))
    try{
      const run=worker=new Worker(new URL('../fit/worker.js',import.meta.url),{type:'module'})
      run.onmessage=({data})=>{
        if(worker!==run)return
        if(data.result){finish(data.result);return}
        const stage=data.stage==='누끼'?'배경 분리':data.stage
        $('fit-progress').textContent=stage+' 중 · '+Math.round(100*data.fraction)+'%'
      }
      run.onerror=run.onmessageerror=()=>{if(worker===run)failed()}
      run.postMessage(photos)
    }catch{failed()}
  }
  update(photos)
  $('fit-open').onclick=$('change-photos').onclick=$('fit-cancel').onclick=edit
  $('cancel-photos').onclick=choose
  $('choose-photos').onclick=()=>$('photo-batch').click()
  $('photo-batch').onchange=e=>select(e.target)
  $('photo-single').onchange=e=>select(e.target,index)
  $('measure').onclick=measure
  $('fit-play').onclick=play
  $('skip-fit').onclick=()=>{finish(fallback('기본 기체를 선택했습니다.'));play()}
  return edit
}
