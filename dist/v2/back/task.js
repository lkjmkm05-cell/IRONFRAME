// 워커 하나가 맡는 계산. share로 받은 자료는 다음 일에도 쓴다.

import {sift, match} from './features.js'
import {meet} from './pairs.js'
import {run, pyr} from './cameras.js'
import {lens, look} from './math.js'
import {scope, depth} from './depth.js'
import {complete} from './fill.js'
import {merge} from './fuse.js'
import {seat} from './place.js'
import {align} from './align.js'

const kept = {}
let chair
const jobs = {
  features: ({gray, i, n, least, turn}) => sift(gray, i, n, least, turn),
  match: ({a, b}) => match(a, b),
  meet,
  // 처음 두 장을 바꿔 가며 푼다. 이어지지 않으면 그 출발점만 버린다.
  cameras: ({start}) => {
    const {pairs, poses, grays, extra, lone} = kept.cameras
    kept.pyramids ??= grays.map(pyr)
    try {
      const {C, X, use, n3, per} = run(pairs, poses, look, {start, ids: [0, 1, 2, 3], pics: kept.pyramids, extra, lone})
      return {C: C.slice(0, 4), X, use: use.slice(0, 4), n3, per: per.slice(0, 4)}
    } catch {
      return null
    }
  },
  depth: ({frame, v, I, near}) => {
    scope(frame)
    return depth(v, I, near, 4, 1)
  },
  complete: ({frame, ...job}) => {
    scope(frame)
    return complete(job)
  },
  merge: ({frame, ...job}) => {
    scope(frame)
    return merge(job)
  },
  begin: job => (chair ??= seat(kept.seat)).begin(job),
  again: job => chair.again(job),
  align
}
const answer =
  port =>
  ({data: {share, value, kind, job}}) => {
    try {
      if (share) {
        if (share === 'lens') lens(value)
        else {
          kept[share] = value
          if (share === 'cameras') kept.pyramids = null
          if (share === 'seat') chair = null
        }
        return port.postMessage({result: true})
      }
      const result = jobs[kind](job),
        move = []
      const find = v => {
        if (ArrayBuffer.isView(v)) {
          if (!move.includes(v.buffer)) move.push(v.buffer)
        } else if (v && typeof v === 'object' && !Array.isArray(v)) Object.values(v).forEach(find)
      }
      find(result)
      port.postMessage({result}, move)
    } catch (error) {
      port.postMessage({error: error.message})
    }
  }
// 첫 메시지는 일을 시키는 쪽과 이어진 통로다.
onmessage = ({data: port}) => {
  port.onmessage = answer(port)
}
