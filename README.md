# 섬동네

2000년대 한국 동네를 바다 위 작은 섬에 짓는 브라우저 게임입니다. 빨간벽돌 필로티 빌라, 간판 달린 상가, 전봇대와 평상이 있는 골목을 마우스로 끌어서 만듭니다.

**[바로 해 보기 →](https://gyuha.com/island-maker2/)**

![타이틀 화면](docs/title.jpg)

## 화면

| 건물 고치기 | 필로티 아래 걷기 | 오토바이 타기 |
|---|---|---|
| ![건물 층수와 필로티를 고치는 화면](docs/edit.jpg) | ![필로티 주차장 앞에 선 주인공](docs/walk.jpg) | ![배달 오토바이를 타고 골목을 달리는 화면](docs/drive.jpg) |

| 밤 | 가을 | 겨울 |
|---|---|---|
| ![불 켜진 밤 풍경](docs/night.jpg) | ![단풍 든 가을 풍경](docs/autumn.jpg) | ![눈 덮인 겨울 풍경](docs/winter.jpg) |

## 할 수 있는 것

- **건물 7종**: 빨간벽돌 빌라, 상가 건물, 2층 양옥, 기와집, 함석지붕 집, 주공아파트, 동네 교회. 모두 1~5층으로 조절하고, 필로티(1층을 비우고 기둥으로 받친 구조)로 바꿀 수 있습니다. 필로티 건물은 최소 2층입니다.
- **섬 꾸미기**: 섬 넓히기, 지형 빚기, 길, 담, 개울과 연못, 식물, 소품 22종, 동물. 길이 물을 만나면 다리가, 담이 길을 만나면 대문이 생깁니다.
- **계절과 시간**: 봄·여름·가을·겨울을 바꾸고, 시각을 돌리거나 흐르게 둡니다. 밤에는 창문과 가로등이 켜집니다.
- **차량**: 경차, 1톤 트럭, 배달 오토바이를 세워 두고, 직접 타고 섬을 돌아다닙니다.
- **걷기와 사진**: 섬에 들어가 직접 걸어 다니고, 화면을 PNG로 저장합니다.
- **저장**: 브라우저에 자동 저장됩니다. 실행 취소는 50단계까지 됩니다.

## 조작법

| 조작 | 동작 |
|---|---|
| 왼쪽 끌기 | 고른 도구로 짓기 |
| 건물 누르기 | 층수·크기·방향·지붕·색 고치기 |
| 오른쪽 끌기 | 돌려 보기 |
| 휠 | 확대·축소 |
| Space + 끌기 | 옮겨 보기 |
| Esc 또는 ` | 둘러보기 (걷는 중이면 걷기에서 나오기) |
| 1 ~ 9, 0, - | 섬 넓히기, 건물, 담, 길, 지형, 물, 식물, 소품, 동물, 지우기, 차량 |
| Ctrl+Z / Ctrl+Y | 실행 취소 / 다시 실행 (Mac은 Cmd) |
| Delete | 고른 건물 철거 |
| W A S D, Shift | 걷기, 달리기 |
| E | 걷다가 옆에 있는 차량에 타기, 내리기 |
| 차량 누르기 (둘러보기) | 바로 타기 |
| W S, A D (차량) | 앞으로·뒤로, 방향 |

## 실행하기

Node.js 20.19 이상(또는 22.12 이상)과 [Task](https://taskfile.dev)가 필요합니다.

```sh
task dev      # 게임 실행
task          # 전체 명령 목록
```

Task가 없으면 `npm ci` 후 `npm run dev`로 실행합니다.

| 명령 | 하는 일 |
|---|---|
| `task build` | 타입 검사와 빌드 (`dist/`) |
| `task test` | 단위 테스트 |
| `task e2e` | 실제 Chrome에서 마우스·키보드 조작 검사 |
| `task check` | 전체 검사 |
| `task deploy` | 빌드본을 GitHub Pages에 배포 |

게임 실행 외의 작업에는 다음 도구가 더 필요합니다.

- 브라우저 검사: Chrome. 실행 옵션이 macOS(Metal) 기준입니다.
- 모델 제작·검사: [sculta](https://github.com/wrong-nebula/sculta)
- 텍스처 제작·검사: [uv](https://docs.astral.sh/uv/). 새로 생성할 때는 [Draw Things](https://drawthings.ai)의 HTTP API를 `localhost:7860`에 켜 둡니다.

## 에셋 만들기

모델은 `models/*.sculta` 코드에서 GLB로, 텍스처는 Draw Things로 생성한 그림을 이음매 없이 다듬어 만듭니다. 게임은 이 부품을 층과 칸 단위로 조립해 건물을 세웁니다. 텍스처마다 프롬프트·시드·모델을 `textures-src/provenance.json`에 기록해 두고, `task check`가 결과물이 원본에서 그대로 다시 만들어지는지 확인합니다.

걷기 모드의 주인공은 Draw Things로 그린 기준 그림(`reference/`)을 재서 `models/kid.sculta`로 만들고, 뼈대·툰 셰이더는 `src/render/kid.ts`가 맡습니다. 걷기·달리기·대기 동작은 [Mixamo](https://www.mixamo.com) 모션캡처를 주인공 체형에 맞게 옮긴 것입니다. three.js 예제 모델 [Xbot.glb](https://github.com/mrdoob/three.js/blob/r188/examples/models/gltf/Xbot.glb)를 내려받아 `node scripts/motions.mjs <Xbot.glb>`를 실행하면 `src/render/kid-motion.json`이 다시 만들어집니다. `node e2e/studio.mjs`를 실행하면 정면·옆·뒤·얼굴·달리기 모습을 `e2e/out/kid-*.png`로 찍어 확인할 수 있습니다. 만드는 순서는 [anime-character-in-code](https://github.com/andrewtdiz/anime-pilot) 스킬을 따랐습니다.

```sh
task models                  # 모델 전체 다시 만들기
task textures -- brick tile  # 고른 텍스처만 다시 생성
```

```
models/*.sculta → build-models.mjs → public/models/*.glb ──────────────┐
                                                                       ├→ 게임에서 조립
Draw Things → textures-src/*.png → textures.py → public/textures/*.png ┘
```

## 폴더 구조

| 경로 | 내용 |
|---|---|
| `src/world/` | 섬 상태, 지형, 건물 배치 규칙, 저장·실행 취소 |
| `src/render/` | Three.js 렌더링, 하늘·바다·조명·후처리 셰이더 |
| `src/ui/` | 도구줄, 아이콘, 썸네일 |
| `src/game.ts`, `src/walk.ts`, `src/drive.ts` | 도구 조작, 걷기, 운전 |
| `models/`, `textures-src/`, `reference/` | 에셋 원본, 캐릭터 기준 그림 |
| `scripts/` | 에셋 제작·검사 |
| `tests/`, `e2e/` | 단위 테스트, 브라우저 검사 |

## 참고

[Tidenook](https://meshy.land/ko/games/tidenook-xlfcimaf26dv)의 구성과 분위기를 참고했습니다. Tidenook의 코드와 에셋은 복사하지 않고 새로 만들었습니다. 간판의 상호는 모두 지어낸 것입니다.
