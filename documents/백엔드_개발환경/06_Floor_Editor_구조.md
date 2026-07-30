# Floor Editor(평면도 편집기) 구조와 백엔드 연동 경로

> 이 문서는 요청하신 "flow editor"를 관리자 앱(`admin/`)의 평면도 편집기인
> **Floor Editor**로 이해하고 작성했습니다. 만약 다른 도구(예: 데이터 흐름도
> 편집기)를 의미하신 거라면 말씀해 주세요 — 그에 맞게 다시 정리하겠습니다.

## 1. Floor Editor가 하는 일

Floor Editor는 관리자 앱(`admin/`, 5174)에서 층별 평면도를 그리는 화면이다.
담당자가 마우스로 방(구역 유형별)을 그리고, 벽/문/계단·엘리베이터 등을
배치하고, 병상 수를 조절하면 그 결과가 곧 "병원 구조" 데이터(층/방/좌표)가
된다. 관련 컴포넌트는 `admin/src/components/editor/`에 모여 있다.

| 파일 | 역할 |
|---|---|
| `EditorCanvas.jsx` | 캔버스(SVG) 핵심 로직 — 클릭+드래그로 방 그리기, 기존 방/벽/문/구조물 선택·이동·크기조절·삭제, undo/redo, 정렬 안내선 |
| `EditorToolbar.jsx` | 상단 툴바 — 그릴 구역 유형 선택, 확대/축소, Grid/Snap, JSON 저장/불러오기, SVG 내보내기 |
| `PolygonLayer.jsx` / `WallLayer.jsx` / `DoorLayer.jsx` / `StructureLayer.jsx` | 각각 방 폴리곤 / 벽 / 문 / 구조물(계단·엘리베이터·에스컬레이터)을 그리고 드래그 상호작용을 담당하는 하위 레이어 |
| `RoomEditor.jsx` | 좌측 "병실 목록" 사이드바 — 검색/선택/삭제 |
| `RoomProperty.jsx` | 우측 "선택한 방 속성" 패널 — 호실 번호/구역 유형/병상 수/센서 개수/대표 상태 편집 |
| `MiniMapPreview.jsx` | 층 전체 미리보기(작은 지도) |

방 모양은 항상 캔버스 크기(1000×700) 대비 0~1로 정규화된 좌표(`polygon:
[[x,y], ...]`)로 저장된다 — 실제 화면 크기와 무관하게 어떤 화면 크기에서도
같은 비율로 그려지도록 하기 위함이다.

## 2. 화면에서 저장까지의 흐름

```
[관리자가 방을 그리거나 속성을 바꿈]
        ↓ (EditorCanvas / RoomProperty 등이 호출)
admin/src/store/useAdminStore.js  ── 관리자 앱의 zustand 전역 상태(hospital 객체)
        ↓ (상태가 바뀔 때마다 subscribe로 감지)
admin/src/backendSync.js          ── 800ms 디바운스 후 PUT /hospital 전송
        ↓ (HTTP)
backend/app/routers/hospital.py   ── SQLite hospital_structure 테이블에 upsert
```

- `useAdminStore`는 이 앱의 유일한 상태 저장소다 — Floor Editor의 모든 조작
  (방 추가/이동/삭제, 벽/문/구조물 편집, 병상 수 조절 등)은 결국 이 store의
  `hospital.floors[...]`를 갱신하는 것으로 귀결된다.
- `admin/src/main.jsx`가 `import "./backendSync"`로 이 동기화 모듈을 앱 시작
  시점에 로드해 두기 때문에, 화면 어딘가에서 명시적으로 "저장" 버튼을 누르지
  않아도 상태가 바뀔 때마다 자동으로 백엔드에 전송된다(`SaveHospitalButton.jsx`의
  "저장" 버튼은 사용자에게 "지금 저장됐다"는 확인 피드백만 주는 용도).
- 디바운스(800ms)를 두는 이유: 드래그 등으로 상태가 매우 짧은 간격으로 여러 번
  바뀔 때마다 매번 전체 구조를 PUT하면 낭비이므로, 마지막 변경 후 800ms 동안
  추가 변경이 없을 때 한 번만 보낸다.

## 3. 저장된 구조가 대시보드까지 전달되는 흐름

```
backend (hospital_structure 테이블)
        ↓ GET /hospital (3초 간격 폴링)
frontend/src/hooks/useHospitalStructurePolling.js
        ↓
frontend/src/store/useDashboardStore.js 의 receiveHospitalStructureSync
   (구조 유효성 검증 → mergeHospitalFromAdmin으로 "구조"만 갱신,
    활성 알람/환자 배정 등 "실시간 상태"는 유지)
```

즉 Floor Editor에서 그린 평면도는 "관리자 앱의 로컬 상태 → 백엔드 DB → 메인
대시보드"까지 최대 몇 초 안에 자동으로 반영된다. 이 경로의 유효성 검증 로직
(빈 구조나 깨진 polygon을 걸러내는 부분)은 `useDashboardStore.js`의
`isValidHospitalStructure`가 담당하며, 이 검증이 왜 필요한지는 그 함수 주변의
코드 주석에 상세히 남아있다(2026-07-30 관련 사고 기록).
