import {holdouts} from './validation/cameras.js'

const byId = id => document.getElementById(id)
const images = Array.from(document.querySelectorAll('.frame img'))
const frames = document.querySelectorAll('.frame')
const records = []
const buttons = []
const format = n => n.toLocaleString('ko-KR')
let current = 0, zoomed = false, x = 0.5, y = 0.5
const mean = list => (list.reduce((s, r) => s + r.metrics.iou, 0) / list.length).toFixed(4)

function choose(index) {
  current = (index + records.length) % records.length
  const {pose, metrics, urls} = records[current]
  byId('angle').textContent = '방위각 ' + pose.yaw + '° · 고도 ' + pose.elevation + '°'
  byId('score').textContent = 'IoU ' + metrics.iou.toFixed(4)
  byId('extra').textContent = '과잉 ' + format(metrics.excess) + ' px'
  byId('lost').textContent = '누락 ' + format(metrics.missing) + ' px'
  images.forEach((image, i) => image.src = urls[i])
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === current))
}

for (const elevation of [0, 35]) {
  const row = document.createElement('div')
  row.className = 'row'
  const label = document.createElement('div')
  label.textContent = elevation ? '위 대각선 35°' : '수평 0°'
  const average = document.createElement('span')
  average.id = 'avg' + elevation
  label.append(average)
  row.append(label)
  holdouts.forEach((pose, index) => {
    if (pose.elevation !== elevation) return
    const button = document.createElement('button')
    button.className = 'cell'
    button.disabled = true
    const yaw = document.createElement('small')
    yaw.textContent = pose.yaw + '°'
    const score = document.createElement('strong')
    score.textContent = '—'
    button.append(yaw, score)
    button.onclick = () => choose(index)
    buttons.push(button)
    row.append(button)
  })
  byId('angles').append(row)
}

byId('next').onclick = () => choose(current + 1)
byId('previous').onclick = () => choose(current - 1)
byId('retry').onclick = () => location.reload()

// Zoom is display-only. All metrics always use the entire 768² frame.
function view(enlarge, cx = .5, cy = .5) {
  const bound = v => Math.max(.25, Math.min(.75, v))
  zoomed = enlarge
  x = bound(cx)
  y = bound(cy)
  byId('full').setAttribute('aria-pressed', !zoomed)
  byId('zoom').setAttribute('aria-pressed', zoomed)
  byId('results').classList.toggle('zoom', zoomed)
  byId('hint').textContent = zoomed ? '드래그로 이동하고, 누르면 전체 화면으로 돌아갑니다.' : '이미지를 누르면 같은 위치가 함께 확대됩니다.'
  for (const img of images) {
    img.style.transform = zoomed ? `translate(${50-200*x}%, ${50-200*y}%) scale(2)` : ''
  }
}
byId('full').onclick = () => view(false)
byId('zoom').onclick = () => view(true, x, y)
for (const frame of frames) {
  let start
  frame.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return
    start = {x, y, px:e.clientX, py:e.clientY, moved:false}
    frame.setPointerCapture(e.pointerId)
  }
  frame.onpointermove = e => {
    if (!e.isPrimary || !start) return
    const dx = e.clientX - start.px, dy = e.clientY - start.py
    if (Math.hypot(dx, dy) > 4) start.moved = true
    if (zoomed && start.moved) view(true, start.x - dx / (2*frame.clientWidth), start.y - dy / (2*frame.clientHeight))
  }
  frame.onpointercancel = () => { start = null }
  frame.onpointerup = e => {
    if (!e.isPrimary || !start) return
    if (!start.moved) {
      const r = frame.getBoundingClientRect()
      view(!zoomed, (e.clientX-r.left)/r.width, (e.clientY-r.top)/r.height)
    }
    start = null
  }
}

function progress(text, percent) {
  byId('status').textContent = text
  byId('progress').value = percent
}
let worker
function fail(message) {
  worker?.terminate()
  byId('status').textContent = '실험 중단 · ' + message
  byId('retry').hidden = false
  byId('progress').hidden = true
}
function update({data}) {
  const {stage, value} = data
  if (stage === 'failure') return fail(data.message)
  if (stage === 'input') progress('입력 마스크 생성 ' + value + ' / 9', value)
  if (stage === 'hull') progress('실루엣 교차 계산 ' + value + '%', 10 + value * .45)
  if (stage === 'mesh') progress('Surface Nets 메시 생성', 56)
  if (stage === 'model') {
    byId('faces').textContent = format(data.triangles)
    progress('평가용 시점 렌더링', 60)
  }
  if (stage === 'result') {
    const {pose, metrics} = data
    const i = records.length
    records.push({pose, metrics, urls:data.images.map(blob => URL.createObjectURL(blob))})
    buttons[i].lastElementChild.textContent = metrics.iou.toFixed(4)
    buttons[i].disabled = false
    if (!i) {
      choose(0)
      byId('results').hidden = false
    }
    progress('미사용 시점 비교 ' + records.length + ' / ' + holdouts.length, 60 + 40*records.length/holdouts.length)
  }
  if (stage === 'done') {
    if (records.length !== holdouts.length) return fail('평가 시점이 누락되었습니다.')
    byId('mean').textContent = mean(records)
    byId('low').textContent = Math.min(...records.map(r => r.metrics.iou)).toFixed(4)
    for (const el of [0,35]) {
      byId('avg'+el).textContent = '평균 ' + mean(records.filter(r=>r.pose.elevation===el))
    }
    byId('loading').hidden = true
    worker.terminate()
  }
}
try {
  worker = new Worker(new URL('./workers/build.worker.js', import.meta.url), {type:'module'})
  worker.onmessage = update
  worker.onerror = e => fail(e.message || '실험 모듈을 불러오지 못했습니다. HTTP 또는 HTTPS에서 실행하세요.')
  worker.postMessage({})
} catch (error) {
  fail(error.message)
}
