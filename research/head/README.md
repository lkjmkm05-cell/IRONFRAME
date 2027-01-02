# 머리 정밀 시험 코드

사이트에서 쓰지 않는 시험용 코드다. 결과와 한계는 `PLAN.md`의 13단계에 있다.
사진은 넣지 않았다. `research/small/1.bmp`부터 `15.bmp`까지(1500×2000, 24비트)를 두고 이 폴더에서 차례로 실행한다.

1. `node afeat.mjs ../auto/m.json`: 사진을 네 가지 면으로 펴서 특징을 잇는다.
2. `node pair.mjs m`: 두 장씩의 위치를 찾는다. 기준 위치 `camA.json`이 있어야 오차를 출력한다.
3. `node inc.mjs m x 1,2,3,4,5,11,12,13,14,15 1`: 한 장씩 붙여 전체 위치를 구한다. 마지막 수는 출발 쌍의 번호다.
4. `node mvs.mjs <위치 파일> <결과 파일> <사진 번호들>`: 깊이를 잰다.
5. `mask.html`: 브라우저에서 분리 모델로 윤곽을 구한다. 사진과 `dist`를 함께 여는 로컬 서버가 필요하다.
6. `node fuse.mjs <깊이 파일> <그림 파일>`: 합쳐서 네 방향으로 그린다.
7. `node ev.mjs <깊이 파일> <뺀 사진 번호> <그림 파일>`: 뺀 사진과 비교한다.

## 몸에 붙이기 시험

1. `out.mjs`: 합친 머리를 점·면·색으로 내보낸다.
2. `place.mjs`: 몸 사진 세 장에 비춰 크기·위치·방향을 맞춘다. 이마 보석의 대략적인 자리(`near`)는 이 로봇에 맞춰 손으로 적었다.
3. `join.js`: 브라우저에서 목을 자르고, 지금 머리를 빼고, 구멍과 뒤통수를 막고, 몸의 색을 다시 입혀 나란히 그린다. 사진과 모형을 내주는 시험용 서버와 `face.js`, `arms2.js`가 있어야 돌아가며, 둘은 사진 이름이 들어 있어 여기 넣지 않았다.
4. `evj.mjs`: 머리 사진을 찍은 자리에서 그린 그림을 실제 사진과 비교한다.

## 목 둘레 메우기 시험

1. 이 폴더를 복사해 `wide.patch`를 적용한다. 재는 범위를 가슴까지 넓힌 설정이다. `mvs.mjs`로 깊이를 `../auto/n10.bin`에 다시 잰다.
2. 복사한 폴더의 `out.mjs`와 `place.mjs`가 가슴의 면(`neck.*`)과 자리(`place2.json`)를 만든다. 머리의 `place.json`이 먼저 있어야 한다.
3. `join.js`의 `head` → `chin` → `neck` → `rebuild` → `actor` 차례로 부른다. `setLow(.16)`으로 시험했다. `gaps`는 드러난 구멍의 비율을 잰다.
4. `shots(모형들, 'chest')`로 그린 뒤 `node evj.mjs <그림 폴더> chest`로 가슴을 비교한다. 머리는 둘 다 `head`로 한다.

## 뒤쪽 위에서 찍은 사진 4장 시험 (`back/`)

1. 이 폴더를 복사해 `back/four.patch`를 적용하고 `back/`의 파일을 덮어쓴다. 사진은 `../small/1.bmp`부터 `4.bmp`까지(뒤, 오른쪽 뒤, 왼쪽 뒤, 더 위)다.
2. `afeat.mjs` → `pair.mjs m` → `inc.mjs m b0 1,2,3,4 0` → `norm.mjs`로 촬영 위치를 구하고 크기를 맞춘다.
3. `msk.mjs`는 나무색 배경을 색으로 가른다. 다른 배경에는 맞지 않는다.
4. `mvs.mjs ../auto/bz.json ../auto/b4.bin 1,2,3,4` → `fuse.mjs` → `out.mjs`. 목과 등판은 `wide.patch`를 더한 복사본에서 `w4.bin`으로 다시 잰다.
5. `fitb.mjs`가 앞뒤 머리를 몸에 맞추고, `asm.mjs`가 하나로 묶으며 가짜 면을 고른다. `back.js`가 전투 각도로 그린다. 몸 모형 자료는 `../arm/`에 있어야 한다.

전신 4장은 `four.patch`와 `back/` 파일 위에 `full.patch`를 더하고, 넓게 잴 때는 `fullwide.patch`를 더한다. 배경은 `msk.mjs` 대신 사이트의 배경 분리 AI로 뗐다. `xval.mjs`는 두 쪽을 서로 상대편 사진과 비교한다(`shift.js` 필요).

13장 시험은 `asm.mjs` 대신 `asm13.mjs`를 쓴다. 먼저 `back.js`의 `finer`로 몸의 면을 나눠 `gd.pos`와 `gd.lab`을 만들고, 그린 뒤 `oneSided`를 부른다. `asm13.mjs`가 읽는 앞머리 면(`fr`)은 어긋남을 재는 데만 쓴다.

## 자동 맞추기 (back/fit/)

손으로 읽은 점 없이 머리를 몸에 놓는다. 그 폴더에 `pose.mjs`, `bmp.mjs`를 두고 돌린다.

1. `node cases.cjs <몸 자료 폴더>` — 시험 네 벌의 자료 위치를 `cases.json`에 쓴다
2. `node own.mjs <몸 자료 폴더>` — 사진의 점마다 어느 부위가 보이는지 적는다
3. `node autofit.mjs <back|full|front|white> <씨앗>` — 맞춘다. 결과는 `out.<자료>.<씨앗>.json`
4. `node judge.mjs`, `node agree.mjs` — 손으로 읽은 점으로 채점, 되풀이끼리 비교(씨앗 1~5가 모두 있어야 한다)

손으로 맞춘 자리는 채점에만 쓴다. `asm13.mjs`는 환경 변수 `PLACE`로 놓을 자리를, `OUT`으로 결과 이름을 받는다.

## 조각·구멍 정리와 가볍게 만들기 (back/)

`asm13.mjs`로 얹은 결과(아래에서는 `ga`)에 차례로 돌린다. 몸 자료 폴더는 환경 변수 `ARM`(끝에 / 를 붙인다)으로 준다.

1. `node mirror.mjs ga gm` — 온전한 뿔을 뒤집어 빠진 쪽에 세운다
2. `node --stack-size=8000 solid.mjs` — 사진 열세 장이 허락하는 덩어리
3. `node --stack-size=8000 shell.mjs gm gs` — 뜬 면을 지우고 겉면으로 메운다. `gs`는 뒤에서, `gsf`는 앞에서 볼 때의 묶음
4. `node lean.mjs gs 60000 gl` — 면을 줄인다
5. `node hole.mjs gl` — 사진에 다시 비추어 뜬 조각과 구멍을 잰다

그릴 때는 `back.js`의 `light`(몸의 면 되돌리기), `oneSided`, `lined`를 쓴다.

## 앞뒤 전환과 동작 (back/blend.js)

`whole(J, 몸, 잘게 나눈 몸, 이름)`은 앞뒤를 서서히 섞는 로봇 하나를 만든다. 그리기 직전에 `look(카메라)`를 부른다. `width`는 섞는 폭(도)이고 0이면 한 번에 바뀐다.

- `film` — 방향·높이·동작을 정해 나란히 그린다
- `spin` — 조금씩 돌리며 앞 그림과 달라진 정도를 잰다
- `gaps` — 몸 안쪽으로 배경이 비치는 넓이를 잰다

`solid.mjs`와 `shell.mjs`는 `mirror.mjs`가 적어 둔 대칭면(`mirror.json`)을 쓰므로 위의 순서대로 돌린다.
