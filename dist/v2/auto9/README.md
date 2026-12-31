# IRONFRAME V64 · 원본 9장 자동 복원 시험

독립 모듈 워커에서 같은 자세의 사진 9장을 받아 카메라와 색상 메시를 추정한다. 조립 화면, 전투, 저장소와 리깅에는 연결하지 않는다. 기존 마커, 대응점 파일, 사용자별 모델 및 정렬값을 받는 경로가 없다.

## 입력 규약

- 첫 장은 정면이다. 다음 사진에서 피사체가 화면 오른쪽을 향하는 순서로 약 45도씩 한 바퀴 돌며 찍은 8장과 위에서 내려다본 1장을 차례로 넣는다. 마지막 사진에서는 피사체 앞이 화면 아래를 향한다. 반대 방향으로 찍었다면 첫 장을 유지하고 둘째부터 여덟째까지 순서를 뒤집는다.
- 한 기체 전체가 들어오는 같은 종횡비의 JPEG를 사용한다. 휴대폰이 기록한 35 mm 환산 초점거리로 화각을 초기화한다. 값이 없으면 32 mm 가정과 경고를 남긴다. 양옆에 배경이 보이고 기체와 그림자가 구분되는 조건을 전제로 한다.
- 무늬가 복잡한 배경, 부분 가림, 심한 반사, 촬영 중의 자세 변화, 순서 오류에 대한 보장은 없다. 스케일은 상대값이다. 실제 길이 측정에는 기준물이 필요하다.

## 로컬 실행 조건

아래 두 외부 의존성은 [vendor](vendor/README.md)에 원본 그대로 들어 있으며 같은 출처에서 불러온다. 사진은 외부로 보내지 않는다. 사진과 결과물은 이 저장소에 포함하지 않는다.

- [ONNX Runtime Web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0) · MIT. 패키지 dist의 `ort.wasm.min.mjs`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm`을 쓴다.
- [BritishWerewolf/U-2-Netp](https://huggingface.co/BritishWerewolf/U-2-Netp) · 모델 카드와 [U²-Net 원본](https://github.com/xuebinqin/U-2-Net)의 Apache-2.0 표시를 확인했다. [rembg 배포본](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx)과 동일한 FP32 ONNX 파일을 사용했다. SHA-256은 `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`이다. 개인 기체의 형상 정보는 없으며 사진별 전경 추정에만 사용한다.

정적 웹 루트를 `dist`로 두고 모듈에서 아래와 같이 호출한다. `files`는 촬영 순서의 File 배열이며 `weights`는 로컬 ONNX Blob이다. 모델을 불러오지 못하면 색상과 경계 분석으로 전환하고 summary.warnings에 원인을 남긴다. 호출 화면에서 이 경고를 표시해야 한다.

```js
const job = new Worker('/v2/auto9/worker.js', {type:'module'})
job.onmessage = ({data}) => {
  if (data.stage) return console.log(data.stage, data.fraction)
  job.terminate()
  if (data.error) throw Error(data.error)
  const {summary, arrays, atlas, images} = data
  console.log(summary, arrays, atlas, images)
}
job.postMessage({files, weights})
```

`arrays`에는 Three.js r160의 비인덱스 position, normal, uv 배열이 들어간다. atlas는 RGBA 바이트와 폭·높이다. 텍스처에 sRGB, flipY=false, 선형 필터를 적용한다. images에는 축소본과 마스크, 투영 윤곽이 들어간다.

## 측정 방법

1. 원본 방향을 반영해 긴 변 1,024픽셀로 읽는다. 320픽셀 경량 모델의 전경 점수와 테두리에서 추정한 배경색, 경계 강도 및 연결 성분으로 이진 마스크를 얻는다.
2. 촬영 순서와 마스크 분포로 카메라를 초기화한다. 전경 광선마다 다른 사진의 실루엣을 가장 적게 벗어나는 깊이를 찾고, 이 깊이 변수를 제거한 연립방정식으로 9대의 카메라를 함께 갱신한다. 정렬 오차는 실제 카메라 좌표와의 차이가 아니다.
3. 신뢰도 가중 Visual Hull, 224³ 격자, Surface Nets, 모서리 보정, QEM 단순화 후 보이는 원본 삼각형에 색상을 투영한다. 보이지 않은 면은 회색이다.
4. 완성 메시를 입력 방향에 다시 투영한다. 자동 마스크와의 IoU는 자체 일치도이다. 새 시점의 검증에는 두 모델을 만든 뒤 별도로 확보한 비교 사진과 별도 평가 절차가 필요하다. 루트에서 `npm test`로 EXIF, 카메라, 자동 정렬, 마스크 및 윤곽 측정의 합성 시험을 실행한다.

### 자동 누끼와 형상 검사

- `summary.masks`는 촬영 순서대로 감지 사유, 수정 전후 높이, 전경에 추가·제거한 픽셀 수, 분리된 후보의 채택 수를 기록한다. 측면을 포함한 한 바퀴의 높이 분포에서 윗면은 제외한다. 배경 제거로 전경이 끊어지거나 지나치게 얇아질 때는 원래 자동 마스크를 유지하고 `uncertain`을 표시한다.
- `summary.alignment.checks`의 `offset`은 추정한 방위각·고도각·회전각이 촬영 규약과 주변 각도에서 벗어난 정도다. 단위는 도다. `alone`은 68³ 검사 격자에서 나머지 사진이 모두 지지하지만 한 장만 거부한 표본 수다. `common`은 모든 사진이 지지한 표본 수다. 한 장만 보여 주는 틈도 있으므로 표본 수만으로 제외하지 않는다.
- 각도가 촬영 간격의 절반을 넘게 벗어나거나 전경 누락이 지속되거나 큰 윤곽 충돌과 신뢰도 저하가 함께 있으면 해당 사진을 제외하고 나머지 사진을 원래 순서로 다시 정렬한다. `excluded`는 1부터 시작하는 사진 번호이고 정상인 경우 null이다. 제외한 사진의 색상 가중치는 0이며 나머지 모든 실루엣의 교집합만 쓴다. 복수의 문제 사진은 번호와 함께 오류로 보고한다.
- 단순화 전후에 모서리를 공유하는 삼각형을 묶는다. 세 축 모두 격자 3칸 이내인 분리 조각만 제거하고 총수를 `summary.removedSpecks`에 기록한다.
- 더 큰 조각은 사진마다 본체와 따로 투영해 비교한다. 윤곽 교차는 팔과 몸통 사이 같은 틈에 실제로 없는 부피를 남기는데, 이런 조각은 없어도 본체만으로 모든 윤곽이 설명된다. 조각만으로 설명되는 전경이 조각 투영의 10% 이하이면 제거하고 `summary.phantoms`에 센다. 누끼 오차를 고려해 사진 1장에서만 전경의 0.5%까지 넘는 것을 허용한다. 그 밖에는 실제로 끊긴 부품이나 섞여 든 배경으로 보고 지우거나 잇지 않으며 오류로 보고한다. 사진 복원 흐름은 `keepParts`로 이런 조각을 남긴다. 실제 프라모델의 날개는 윤곽 교차에서 본체와 떨어질 수 있기 때문이다.
- `summary.unknown`은 최초 사진 투영에서 색을 배정하지 못한 면적 비율이다.
