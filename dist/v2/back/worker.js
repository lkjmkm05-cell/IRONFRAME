// 뒤쪽 머리 사진 네 장과 이미 만든 로봇을 받아 뒷머리를 만든다. 사진은 이 기기 밖으로 나가지 않는다.
import {segment} from '../auto9/isnet.js'
import {focal35} from '../auto9/lens.js'
import {outlines} from './outline.js'
import {crew} from './pool.js'
import {rebuild} from './build.js'

async function pixels(file, width, height) {
  const source = await createImageBitmap(file)
  try {
    const context = new OffscreenCanvas(width, height).getContext('2d', {willReadFrequently: true})
    context.imageSmoothingQuality = 'high'
    context.drawImage(source, 0, 0, width, height)
    return context.getImageData(0, 0, width, height).data
  } finally {
    source.close()
  }
}
const solid = rgba => {
  const n = rgba.length / 4,
    rgb = new Uint8Array(3 * n)
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) rgb[3 * i + k] = rgba[4 * i + k]
  return rgb
}
// 몸 사진의 윤곽 안에서 본 기체의 색. 사진은 윤곽의 두 배 크기다.
const palette = ({width, views}) => {
  const list = []
  for (const {rgb, mask} of views)
    for (let q = 0; q < mask.length; q += 3)
      if (mask[q]) {
        const o = 3 * (2 * ((q / width) | 0) * 2 * width + 2 * (q % width))
        list.push(rgb[o], rgb[o + 1], rgb[o + 2])
      }
  return Uint8Array.from(list)
}
const unfit = (why, code) => Object.assign(Error(why), {unfit: true, code})

async function open(files, mm) {
  const sizes = []
  let lens = 0
  for (const file of files) {
    let image
    try {
      image = await createImageBitmap(file)
    } catch {
      throw unfit('열 수 없는 사진이 있습니다.', 'open')
    }
    sizes.push([image.width, image.height])
    image.close()
    lens ||= focal35(new Uint8Array(await file.slice(0, 65536).arrayBuffer())) ?? 0
  }
  const [w, h] = sizes[0]
  if (sizes.some(([a, b]) => Math.abs(a / b / (w / h) - 1) > 0.01)) throw unfit('네 사진의 화면 비율이 서로 다릅니다.', 'aspect')
  if (Math.min(w, h) < 900) throw unfit('사진이 너무 작습니다.', 'small')
  // 대각선을 2,500화소로 맞춘다. 절반 크기의 윤곽과 겹치도록 짝수로 둔다.
  const k = 2500 / Math.hypot(w, h),
    width = 2 * Math.round((w * k) / 2),
    height = 2 * Math.round((h * k) / 2)
  return {width, height, focal: ((lens || mm || 46) / 43.27) * 2500}
}
onmessage = async ({data: {packed, labels, rig, views, files, mm, ports, most}}) => {
  const say = (stage, fraction) => postMessage({stage, fraction}),
    notes = []
  try {
    const back = await open(files, mm),
      small = []
    for (const file of files) small.push({width: back.width / 2, height: back.height / 2, rgba: await pixels(file, back.width / 2, back.height / 2)})
    say('배경', 0)
    const cut = await segment(small, (stage, f) => say('배경', stage === '모델' ? 0.5 * f : 0.5 + 0.5 * f), false, {inspectHoles: false})
    back.photos = []
    for (const file of files) back.photos.push(solid(await pixels(file, back.width, back.height)))
    const {width, height} = views[0],
      body = {width, height, views: []}
    for (const {slot, matrix, eye, mask, file} of views)
      body.views.push({slot, matrix, eye, mask, rgb: solid(await pixels(file, 2 * width, 2 * height))})
    back.masks = outlines(small, cut.masks, palette(body))
    const made = await rebuild({packed, labels, rig, body, back}, crew(ports), {say, most, log: (name, value) => notes.push([name, value])})
    if (made.shots) postMessage({shots: made.shots.map(({photo, ...v}) => ({...v, file: files[photo]})), notes})
    else postMessage({made, notes})
  } catch (error) {
    postMessage({error: error.message, unfit: !!error.unfit, code: error.code, notes})
  }
}
