# IRONFRAME V64 사진 9장 분리 파츠 시험

이 모듈은 팔을 몸통에서 떼고 선 기체를 대상으로 한 비교 실험이다. 기존 조립 모드와 저장소는 변경하지 않는다. 전투 카메라로 동작을 비교하며 실제 승패나 공격 판정을 바꾸지 않는다.

## 입력과 실행

- 정면부터 45° 간격 8장과 윗면 1장을 `auto9` 순서대로 넣는다. 마스크는 같은 구도의 흰색 전경과 검은색 배경으로 된 이미지 9장이다. 긴 변을 1,024픽셀로 맞춘다.
- `guides`는 관절을 확인한 좌표계의 `pins`, `height`, `ground`, `stride`, `soles`만 받는다. Y축이 위쪽, +Z가 정면이다. `frame.js`가 필요한 핀 이름과 순서를 검사한다. 이전 모델의 메시, 면 지정값, 칠하기 기록, 기체별 도색 정보는 사용하지 않는다.
- `cameras`는 동일한 사진과 마스크로 얻은 `auto9`의 정렬 결과 배열이다. 각 항목의 투영 행렬과 카메라 위치, 신뢰도만 사용한다. 생략하면 워커가 같은 정렬기를 실행한다. 핀과 카메라는 같은 기준 좌표계를 사용해야 한다.
- 브라우저 모듈에서 다음과 같이 실행한다. `scene`은 `dist/t.js`로 만든 Three.js 장면이다. `photos`와 `masks`는 각각 File 배열이다.

```js
import {templateBody} from './render.js'

export function runTrial(scene, photos, masks, guides, cameras, show, ready) {
  const worker = new Worker(new URL('./worker.js', import.meta.url), {type:'module'})
  worker.onerror = e => { worker.terminate(); show(e.message) }
  worker.onmessage = ({data}) => {
    if (data.stage) return show(data.stage)
    worker.terminate()
    if (data.error) return show(data.error)
    const {model,atlas} = data
    const canvas = document.createElement('canvas')
    canvas.width = atlas.width
    canvas.height = atlas.height
    canvas.getContext('2d').putImageData(new ImageData(atlas.data, atlas.width, atlas.height), 0, 0)
    show(model.notes.join('\n'))
    ready(templateBody(scene, model, canvas), model)
  }
  worker.postMessage({photos, masks, guides, cameras})
}
```

장면을 그리기 전 `actor.draw(mode, phase, parts, flag)`를 호출한다. 동작 이름은 `idle`, `walk`, `punch`, `kick`이며 한 주기는 0 이상 1 미만이다. `parts`는 파츠별 색, `flag`는 추정 영역 표시다. 둘 중 하나만 켠다. 종료 시 `actor.dispose()`로 자원을 해제한다.

## 형상과 색의 근거

1. 관절을 기준으로 부품별 측정 범위를 먼저 정한다. `carve`로 얻은 9방향 실루엣의 공통 영역에서 각 파츠의 단면을 측정한다. 파츠를 가로질러 공유되는 메시를 만들지 않는다.
2. 몸통과 팔다리는 높이별 16방향 지지선을 이용해 두께가 변하는 닫힌 단면으로 만든다. 판형 파츠는 `contour.js`의 외곽과 구멍, `photo-mesh.js`의 자유 윤곽 장비 메시, `forge.js`의 `section`을 재사용한다. 앞뒤 깊이는 사진에서 얻은 측정값으로 맞춘다. 기존 완성 기체의 기본 장갑과 기종별 규칙은 호출하지 않는다.
3. 관절 부근은 서로 겹칠 수 있게 측정한다. 각 파츠는 `artic/motion.js`의 강체 행렬 하나만 따른다. 양 날개는 가슴에 연결된 서로 다른 축을 사용한다.
4. 9장 각각에 모든 파츠를 투영해 가장 앞에 있는 표면만 색 후보로 삼는다. 같은 파츠 안에서 인접한 면끼리 일관된 사진을 선호한다. 관측이 부족한 면은 추정 또는 미확인으로 남긴다. 확인하지 못한 색은 평상시에도 붉은 빗금으로 표시한다. 추정 영역 보기에서는 노랑이 추정, 빨강이 미확인이다. 형상 근거가 부족한 파츠는 생략하고 `missing`과 `notes`에 기록한다.
5. 5만 삼각형을 넘으면 결과를 내보내지 않는다. 테스트는 저장소 루트에서 `npm test`로 실행한다.

## 비교 해석

통짜 방식은 앞서 58획을 보정한 결과다. 양쪽 모두 기존 마스크 4장 보정과 핀 20개 중 18개 위치 보정을 공유한다. 새 모델의 파츠 칠하기 0회는 이 준비 과정을 제외한 수치다. 따라서 원본 사진만으로 완전 자동 제작이 검증된 것은 아니다.

이 시험에서 22개 파츠와 삼각형 22,000개가 생성됐다. 입력 사진 9장의 평균 실루엣 IoU는 통짜 0.964, 분리 파츠 0.920이다. 미사용 시점에 대한 점수는 아니다. 전투 크기의 서 있는 방향, 사선, 측면, 후면에서 각 동작 64개 시점과 두 화면 크기를 비교했다. 분리된 조각이 보이지 않아도 겹침은 있을 수 있다. 주먹 동작에서 위팔과 날개의 교차가 64개 시점 중 0개에서 28개로 늘었다. 고유한 장갑 굴곡, 가려진 관절과 발바닥, 다른 구조의 기체, 실기기 성능은 추가 검증이 필요하다.
