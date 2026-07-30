# 업데이트 이력

## 2026-07-30 — 백엔드 연동 및 더미 센서 구축

프론트엔드와 백엔드를 연결하고, 실제 mmWave 센서가 아직 준비되지 않은 상태에서도
동일한 데이터 형식으로 테스트할 수 있도록 더미 센서 파이프라인을 구축했다.
센서 데이터 스펙은 `/home/buych1/mmwave/질의응답.txt`(FastAPI + PostgreSQL + REST + 1초 polling)를 기준으로 삼았다.

### 1. 백엔드 (`backend/`, FastAPI + PostgreSQL/SQLAlchemy)

- `POST /ingest/status` — 센서(실제/더미 공용)로부터 화장실 칸(stall) 상태를 수신해 `stall_id` 기준으로 upsert
- `GET /stalls/status` — 프론트엔드가 1초 주기로 폴링할 최신 상태 목록 반환
- `GET/POST/PUT/DELETE /patients` — 환자 정보를 센서 데이터와 별개의 DB 테이블(`patients`)에 저장하는 CRUD API. 서버 최초 기동 시 프론트엔드 데모 데이터와 동일한 환자 14명을 시드로 적재
- 서버 기동 시 화장실 1~8칸 초기 행 자동 생성(`StallStatus`), CORS는 `http://localhost:5173` 허용
- 구성 파일: `app/main.py`, `app/models.py`, `app/schemas.py`, `app/database.py`, `app/config.py`, `app/routers/{ingest,stalls,patients}.py`, `app/seed_data.py`

### 2. 더미 센서 스크립트 (`dummy-sensor/`)

- 실제 센서 프로그램과 완전히 분리된 독립 스크립트/폴더로 구성 — 실제 하드웨어 도입 시 이 스크립트를 끄고 실제 센서 프로그램이 동일한 `/ingest/status`를 호출하기만 하면 됨
- 화장실 1~8칸에 대해 1초마다 `POST /ingest/status` 전송
- 칸별 상태(빈칸/재실/호흡이상/낙상)를 낮은 확률로 전이시키는 간단한 상태 머신으로 실제 상황처럼 시뮬레이션

### 3. 프론트엔드 연동 준비

- `services/backendApi.js`, `api/stallApi.js` 신설 — `/api` 접두사가 없는 백엔드 루트 경로(`/ingest/status`, `/stalls/status`)를 위한 별도 axios 인스턴스(기존 `services/axios.js` 스텁과는 분리)
- `hooks/useStallStatusPolling.js` — `GET /stalls/status`를 1초마다 폴링
- `store/useDashboardStore.js` — `stallStatus` 상태 슬라이스 및 `setStallStatus` 액션 추가
- `components/dashboard/StallStatusPanel.jsx` — Monitoring 화면 우측 패널에 "화장실 센서 (실시간)" 카드로 노출, `pages/Dashboard.jsx`에 마운트
- 관련 스타일을 `styles/layout.css`에 추가

### 검증

- 더미 센서 → 백엔드 `/ingest/status` → DB → `/stalls/status` 파이프라인을 실제로 붙여 값이 반영되는지 확인
- `npm run build`, `npx vitest run`(17/17) 통과

### 다음 작업 후보

- `PatientsManager` 등 기존 환자 관리 화면을 로컬 zustand(localStorage) 방식에서 `/patients` API 연동으로 전환
- 화장실 칸(stall) 상태를 기존 병실/구역(zone) 알람 파이프라인과 통합할지 여부 결정
