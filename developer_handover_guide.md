# 스마트요양병원 관제 시스템 — 개발자 인수인계 가이드

> 이 문서는 `smart-hospital-dashboard` 저장소 전체 소스 코드를 분석하여 작성되었습니다.
> 처음 이 코드베이스를 인수받는 개발자가 전체 흐름과 세부 로직을 파악할 수 있도록,
> 설계 의도(왜 이렇게 만들었는가)와 실제 코드 위치를 함께 명시합니다.

---

## 1. 프로젝트 개요 및 핵심 기술 스택

### 1.1 프로젝트가 하는 일

**스마트요양병원 관제 시스템**은 60GHz mmWave 레이더 센서를 이용해 요양병원의 병실/공용구역
상태를 층별 배치도 위에서 실시간으로 관제하는 시스템이다. 센서가 낙상·호흡이상·움직임없음·
센서오류 4종 이벤트를 감지하면, 해당 구역이 배치도 위에서 색으로 즉시 표시되고 담당자가
알람 패널에서 확인·처리한다.

- **기간**: 2026.07.17 ~ 2026.07.31 (2주)
- **인원**: 3명 — 김하정(팀장, 실시간 관제 프론트엔드), 지기석(관리/설정 프론트엔드 + 백엔드 연동 검증), 배창현(백엔드)
- **실제 납품 대상**: 요양병원. 현재 저장소의 병원/환자 데이터는 전부 코드 안에 미리 채워둔 가상 시드 데이터이며, 실제 환자 실명·개인식별정보는 어디에도 저장하지 않는다는 원칙이 
    전 코드베이스에 일관되게 적용되어 있다(설계 의도 — 알람/이벤트에 "누구에게 일어난 일인지"를 담지 않고 "어느 위치에서 감지됐는지"만 남긴다).

### 1.2 시스템 구성 — 독립된 3개 앱 + 1개 보조 스크립트

이 저장소는 단일 앱이 아니라 **origin(포트)이 서로 다른 독립 프로젝트 4개**로 구성된다.
각자 자체 `package.json`(또는 `requirements.txt`)과 실행 방법을 갖고, 서로는 오직
백엔드 REST API를 통해서만 데이터를 주고받는다(같은 브라우저라도 origin이 다르면
`localStorage`를 공유하지 않기 때문 — 자세한 배경은 §5, §11 참고).

| 프로젝트 | 경로 | 기본 포트 | 역할 | 사용자 |
|---|---|---|---|---|
| **frontend** | `frontend/` | 5173 | 메인 관제 대시보드 — 실시간 모니터링/호실 관리/로그 분석/설정 | 병원 스태프(간호사 등) |
| **admin** | `admin/` | 5174 | 관리자 앱 — 층/호실 구조 편집(Floor Editor), 테스트 알람, 센서 연동 설정 | 시스템 설치/구성 담당자 |
| **backend** | `backend/` | 8000 | FastAPI + SQLite REST API — 병원 구조·센서 이벤트를 실제로 저장 | frontend/admin/dummy-sensor가 호출 |
| **dummy-sensor** | `dummy-sensor/` | - (스크립트) | 실제 센서 없이 무작위 이벤트를 backend로 전송하는 시연용 파이썬 스크립트 | 개발/데모 |

```mermaid
flowchart LR
    subgraph Browser["브라우저"]
        FE["frontend (5173)\n병원 스태프용 관제 대시보드"]
        AD["admin (5174)\n구조 편집 · 테스트 알람"]
    end

    subgraph Server["백엔드 서버"]
        API["FastAPI (8000)\nrouters: hospital / events / uploads"]
        DB[("SQLite\nhospital.db")]
    end

    DS["dummy-sensor\n(파이썬 스크립트)"]

    AD -- "PUT /hospital (구조 저장, 800ms debounce)" --> API
    FE -- "GET /hospital (3초 폴링)" --> API
    FE -- "GET /events?since_id= (1초 폴링)" --> API
    AD -- "POST /events/ingest (테스트 알람 전송)" --> API
    DS -- "POST /events/ingest (무작위 이벤트)" --> API
    API -- "읽기/쓰기" --> DB
    AD -- "POST /upload/image (평면도·로고)" --> API
    API -- "GET /uploads/&lt;file&gt; (정적 서빙)" --> FE
    API -- "GET /uploads/&lt;file&gt; (정적 서빙)" --> AD
```

이전(2026-07-30 이전) 버전에서는 admin의 "테스트 알람"이 `window.open()` +
`postMessage`로 frontend 탭에 직접 알람을 꽂아 넣는 **임시 다리** 방식이었으나,
2026-07-31 최종 산출물 커밋(`9c7cd2c`)에서 backend가 실제로 연동되며 이 방식은
완전히 제거되고 위 다이어그램의 backend 경유 방식 하나로 통합되었다. 지금 admin과
frontend 사이의 유일한 직접 연결은 사이드바 "관리자" 버튼이 `window.open()`으로
admin 탭을 새로 여는 것뿐이며(`frontend/src/adminLink.js`), 그 외 모든 데이터
동기화는 backend를 거친다.

### 1.3 핵심 기술 스택

| 영역 | 기술 | 버전 | 도입 이유 |
|---|---|---|---|
| **frontend / admin 공통** | React | ^19.2.7 | UI 렌더링 |
| | React Router DOM | ^7.18.1 | **frontend만 사용** — `/`, `/rooms`, `/logs`, `/settings` 라우팅. admin은 화면이 2개뿐이라 라우터 없이 `useState`로 화면 전환(`admin/src/App.jsx`) |
| | Zustand | ^5.0.14 | 전역 상태 관리 — Redux 대비 보일러플레이트가 적어 채택. `persist` 미들웨어로 localStorage 자동 저장까지 겸함 |
| | lucide-react | ^1.24.0 | 아이콘 |
| | Vite | ^8.1.1 | 빌드/개발 서버. **Node.js `^20.19.0` 또는 `>=22.12.0` 필요**(vite 8 engines 명시) |
| | Vitest + Testing Library | ^4.1.10 / ^16.3.2 | **frontend만** 테스트 작성됨(§2, §10 참고) |
| | ESLint | ^10.6.0 | 정적 분석 |
| **backend** | FastAPI | >=0.115 | REST API 프레임워크 |
| | SQLAlchemy | >=2.0 | ORM — SQLite 테이블 정의/쿼리 |
| | Pydantic | >=2.9 | 요청/응답 스키마 검증 |
| | Uvicorn | >=0.32 | ASGI 서버 |
| | python-multipart | >=0.0.12 | 이미지 업로드(`multipart/form-data`) 처리에 필요 |
| | SQLite (WAL 모드) | - | 별도 DB 서버 설치 없이 파일 하나로 동작 — 소규모 배포를 고려한 선택. 동시 쓰기 대비 WAL + `busy_timeout` 설정(`backend/app/database.py`) |
| **dummy-sensor** | requests | >=2.32 | backend에 HTTP로 이벤트 전송 |

> **참고**: 저장소 루트에도 `package.json`(react-router-dom, lucide-react만 명시)이
> 존재하지만 어떤 워크스페이스 설정(`workspaces` 필드)이나 스크립트도 없어 frontend/admin
> 빌드에 관여하지 않는다 — 실수로 루트에서 `npm install`을 한 번 실행해 남은 흔적으로
> 보인다(§12 기술 부채 참고).

---

## 2. 로컬 실행 방법

### 2.1 필요한 언어 및 런타임 버전

| 런타임 | 요구 버전 | 확인 방법 | 비고 |
|---|---|---|---|
| Node.js | `^20.19.0` 또는 `>=22.12.0` | `node -v` | frontend/admin이 사용하는 Vite 8의 최소 요구사항. 이 저장소에 `.nvmrc`/`engines` 필드는 없으므로 위 범위를 벗어나면 `vite`/`vitest` 실행 시 오류가 날 수 있다 |
| npm | Node.js에 포함된 버전 | `npm -v` | 워크스페이스 설정 없음 — frontend/admin 각각 별도로 `npm install` 필요 |
| Python | 3.10 이상 권장 | `python --version` | `backend/requirements.txt`에 Python 버전 명시는 없으나 FastAPI 2.x/Pydantic 2.x 최신 버전 기준 |

### 2.2 패키지 설치 방법

4개 프로젝트를 각각 독립적으로 설치해야 한다(모노레포이지만 워크스페이스로 묶여있지 않음). 

```bash
# 1) frontend
cd frontend
npm install

# 2) admin
cd ../admin
npm install

# 3) backend (가상환경 권장)
cd ../backend
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS/Linux
source .venv/bin/activate
pip install -r requirements.txt

# 4) dummy-sensor (선택 — 실제 센서 없이 시연할 때만)
cd ../dummy-sensor
pip install -r requirements.txt
```

### 2.3 환경변수(.env) 설정

frontend/admin 각각 `.env.example`이 있고, 실제 실행 전 `.env`로 복사해서 쓴다.
**단, 코드에는 이미 기본값(fallback)이 박혀 있어(`import.meta.env.VITE_API_URL ||
"http://localhost:8000"` 형태) 로컬 기본 포트(5173/5174/8000) 그대로 쓸 거라면
`.env` 파일이 없어도 그대로 동작한다** — `.env`는 포트를 바꾸거나 배포 환경에서만
실질적으로 필요하다.

```bash
# frontend/.env  (frontend/.env.example 복사)
VITE_API_URL=http://localhost:8000    # backend 주소
VITE_ADMIN_URL=http://localhost:5174  # 사이드바 "관리자" 버튼이 여는 admin 앱 주소

# admin/.env  (admin/.env.example 복사)
VITE_API_URL=http://localhost:8000    # backend 주소
```

backend는 `backend/app/config.py`가 다음 환경변수를 읽는다(선택 사항, 배포 시에만 필요):

```bash
DATABASE_URL=sqlite:////absolute/path/hospital.db  # 미지정 시 backend/hospital.db 절대경로 고정
CORS_ORIGINS=http://localhost:5173,http://localhost:5174  # 콤마 구분, 미지정 시 5173/5174 기본 허용
```

### 2.4 실행 및 빌드 명령어

4개 프로세스를 **동시에(터미널 4개)** 띄워야 전체 기능이 동작한다. backend를 먼저
띄우는 것을 권장한다(frontend/admin의 폴링·동기화가 backend를 전제로 하기 때문 —
backend가 없어도 첫 화면은 로컬 시드 데이터로 뜨지만, 구조 동기화/실제 이벤트는 동작하지 않는다).

**프로젝트 루트 디렉터리 기준**

```bash
# 터미널 1 — backend (포트 8000)
cd backend
.venv\Scripts\activate            # Windows, macOS/Linux는 source .venv/bin/activate
uvicorn app.main:app --reload --port 8000

# 터미널 2 — frontend (포트 5173)
cd frontend
npm run dev

# 터미널 3 — admin (포트 5174)
cd admin
npm run dev

# 터미널 4 — dummy-sensor (선택, 실제 센서 없이 알람을 자동 발생시키고 싶을 때)
cd dummy-sensor
python dummy_sensor.py
```

| 명령어 | 위치 | 설명 |
|---|---|---|
| `npm run dev` | frontend, admin | Vite 개발 서버 |
| `npm run build` | frontend, admin | 프로덕션 빌드(`dist/`) |
| `npm run preview` | frontend, admin | 빌드 결과 로컬 프리뷰 |
| `npm run lint` | frontend, admin | ESLint 검사 |
| `npm run test` | frontend만 | Vitest 실행(admin에는 테스트 스크립트/설정 없음 — §12) |
| `uvicorn app.main:app --reload --port 8000` | backend | 개발 서버(코드 변경 시 자동 재시작) |

### 2.5 개발 환경에서 반드시 필요한 설정 / 주의사항

- **DB 파일 위치**: `backend/hospital.db`(+ `-shm`/`-wal`)가 `backend/app/config.py`에서
  이 파일(`config.py`) 기준 절대경로로 고정되어 있다 — **어느 디렉토리에서 `uvicorn`을
  실행해도** 항상 같은 DB 파일을 본다(예전에는 상대경로라 실행 위치에 따라 DB가
  달라지는 사고가 있었음, `backend/app/config.py` 주석 참고).
- **업로드 파일 저장 위치**: `backend/uploads/`(자동 생성) — 평면도/로고 이미지가
  실제 파일로 저장된다. Git에는 커밋되지 않도록 `.gitignore` 확인 필요(현재 예시
  파일 하나가 커밋되어 있음 — §12).
- **CORS**: `backend/app/config.py`의 `CORS_ORIGINS` 기본값이 `localhost:5173`/`5174`만
  허용한다 — 다른 포트로 frontend/admin을 띄우면 CORS 에러가 나므로 `.env`의 포트와
  반드시 맞춰야 한다.
- **동시 실행 필수**: admin에서 구조를 편집해도 backend가 꺼져 있으면 800ms 후
  `PUT /hospital`이 실패하고(`admin/src/backendSync.js`), frontend는 그 변경을
  영원히 받지 못한다 — 반드시 backend까지 함께 띄워야 "구조 편집 → 대시보드 반영"
  흐름을 확인할 수 있다.
- **SQLite 동시 쓰기**: WAL 모드 + `busy_timeout=5000`이 `backend/app/database.py`의
  `connect` 이벤트에서 자동 설정되므로 별도 조치 불필요.

---

## 3. 전체 디렉토리 구조 및 각 폴더별 역할 설명

`node_modules`, `.git`, `dist`, `build`, `.venv`, `__pycache__` 등 빌드 산출물/의존성
폴더는 제외하고, 실제 비즈니스 로직이 담긴 구조만 표시한다.

```text
smart-hospital-dashboard/
├── frontend/                          # 메인 관제 대시보드 (병원 스태프용, 포트 5173)
│   ├── .env.example                   # VITE_API_URL / VITE_ADMIN_URL 예시
│   ├── vite.config.js                 # Vite 빌드 설정
│   ├── src/
│   │   ├── main.jsx                   # 진입점 — BrowserRouter/ThemeProvider로 App 감싸 mount
│   │   ├── App.jsx                    # 전역 폴링 훅(구조/이벤트) 실행 + AppRouter 렌더
│   │   ├── adminLink.js               # 사이드바 "관리자" 버튼 → admin 앱을 새 탭으로 여는 함수
│   │   ├── router/
│   │   │   └── AppRouter.jsx          # URL(/, /rooms, /logs, /settings) → 페이지 컴포넌트 매핑
│   │   ├── pages/                     # 라우트 1개당 파일 1개 (화면 최상위 컴포넌트)
│   │   │   ├── Dashboard.jsx          # "/" 모니터링 — 층별 평면도 + 알람 패널 + 이벤트 타임라인
│   │   │   ├── RoomsManager.jsx       # "/rooms" 호실별 관리 — 환자 배정/이동/퇴실, 고위험 병실 지정
│   │   │   ├── LogAnalysis.jsx        # "/logs" 실시간 알람 + 이력 조회 + 통계·분석 (서브탭 3개)
│   │   │   └── SettingsPage.jsx       # "/settings" 테마/서버연결/사용자권한/알림 설정
│   │   ├── store/
│   │   │   ├── useDashboardStore.js   # ★핵심★ 전역 상태(zustand+persist) — 병원/알람/이력/사용자 전부
│   │   │   └── useDashboardStore.test.js
│   │   ├── hooks/
│   │   │   ├── useHospitalStructurePolling.js  # GET /hospital 3초 폴링 → 구조 동기화
│   │   │   ├── useSensorEventPolling.js        # GET /events 1초 폴링 → triggerAlarm 호출
│   │   │   └── useTheme.js                     # 다크/라이트 테마 토글
│   │   ├── data/
│   │   │   └── floorsData.js          # ★핵심★ 방/구역/상태/알람 도메인 모델 + 시드 데이터 생성 함수
│   │   ├── config/
│   │   │   └── hospital.config.js     # 최초 실행 시 로컬 시드(가상 병원 데이터) 정의
│   │   ├── constants/
│   │   │   └── storageKeys.js         # localStorage 키 문자열 상수 모음
│   │   ├── utils/
│   │   │   └── stats.js               # 알람/이벤트 원본 데이터를 통계로 집계하는 순수 함수 모음
│   │   ├── components/
│   │   │   ├── floor/                 # FloorCanvas 등 — 평면도 SVG 렌더링(방/벽/문/구조물)
│   │   │   ├── room/                  # 방 폴리곤/라벨/툴팁, 계단·엘리베이터 아이콘
│   │   │   ├── alarm/                 # AlarmPanel — 우측 실시간 알람 목록
│   │   │   ├── event/                 # EventTimeline — 발생/해제 이력 타임라인
│   │   │   ├── patient/               # BedEditForm — 병상 환자 배정/수정 폼
│   │   │   ├── stats/                 # TrendBarChart — 통계 막대그래프
│   │   │   ├── dashboard/             # KPI 패널, 툴바, 층 선택, 상태 필터, 시스템 상태 카드 등
│   │   │   ├── common/                # ConnectionBanner(백엔드 연결 끊김 배너), NotificationToast
│   │   │   └── layout/                # Header/Sidebar/MainLayout — 전체 레이아웃 골격
│   │   └── themes/                    # ThemeProvider/ThemeContext — 다크모드 구현
│   └── public/hospitals/hospital-001/maps/   # 데모용 평면도 이미지(1F/2F 샘플)
│
├── admin/                             # 관리자 앱 (설치/구성 담당자용, 포트 5174, frontend와 완전 별개 앱)
│   ├── .env.example                   # VITE_API_URL 예시
│   ├── src/
│   │   ├── main.jsx                   # 진입점 — App mount + backendSync.js를 부수효과로 import
│   │   ├── App.jsx                    # editingFloorId 유무로 AdminPage / FloorEditor만 전환(라우터 없음)
│   │   ├── backendSync.js             # ★핵심★ store 변경 감지 → 800ms 디바운스 후 PUT /hospital
│   │   ├── pages/
│   │   │   ├── AdminPage.jsx          # ★핵심★ 메인 화면 — 구조관리/테스트알람/데이터(센서연동) 3탭
│   │   │   └── FloorEditor.jsx        # 층 하나의 캔버스 기반 CAD 스타일 구조 편집기
│   │   ├── store/
│   │   │   └── useAdminStore.js       # ★핵심★ admin 전용 상태 — hospital 구조 + 센서연동 설정
│   │   ├── components/
│   │   │   ├── editor/                # EditorCanvas 등 10개 — 드래그로 방 그리기, 벽/문/구조물 배치
│   │   │   ├── hospital/              # 병원정보/로고/층·건물 관리, 저장 버튼
│   │   │   └── room/                  # 계단/엘리베이터 아이콘(frontend와 동일 컴포넌트 별도 사본)
│   │   ├── data/floorsData.js         # frontend와 동일한 도메인 모델(별도 사본 — §12 중복 코드)
│   │   ├── config/hospital.config.js  # 최초 실행 시 로컬 시드(frontend와 별도 사본)
│   │   └── utils/
│   │       ├── uploadImage.js         # POST /upload/image 호출 — 평면도/로고를 실제 파일로 업로드
│   │       ├── alignmentGuides.js     # 캔버스 드래그 시 정렬 안내선(스냅) 계산
│   │       └── structureGeometry.js   # 벽/문 좌표·SVG path 계산(frontend의 동일 파일과 쌍)
│
├── backend/                           # FastAPI + SQLite REST API (포트 8000)
│   ├── requirements.txt
│   ├── hospital.db (+ -shm/-wal)      # SQLite DB 파일 (WAL 모드)
│   ├── uploads/                       # 업로드된 평면도/로고 이미지 실제 저장 위치
│   └── app/
│       ├── main.py                    # ★핵심★ FastAPI 앱 진입점 — CORS, 라우터 등록, /health, 정적서빙
│       ├── config.py                  # DATABASE_URL/CORS_ORIGINS 환경변수 로드
│       ├── database.py                # SQLAlchemy 엔진/세션/get_db 의존성, WAL pragma 설정
│       ├── models.py                  # ORM 모델 — HospitalStructure(구조 스냅샷), SensorEvent(이벤트)
│       ├── schemas.py                 # Pydantic 스키마 — SensorEventIn/Out (alarm_type Literal 검증)
│       └── routers/
│           ├── hospital.py            # GET/PUT /hospital — 구조 저장/조회 (단일 행 upsert)
│           ├── events.py              # POST /events/ingest, GET /events, GET /events/max-id
│           └── uploads.py             # POST /upload/image — 이미지 업로드 처리
│
├── dummy-sensor/                      # 실제 센서 없이 테스트하기 위한 가상 센서 스크립트
│   ├── requirements.txt
│   └── dummy_sensor.py                # GET /hospital로 구역 목록을 가져와 무작위로 POST /events/ingest
│
└── documents/                         # 기획/설계/변경이력/인수인계 문서 (코드 아님)
    ├── 세팅/                          # 초기 화면기획·제안서 등 설계 단계 자료
    ├── 백엔드_개발환경/                # backend/dummy-sensor 개발환경, DB 스키마, API 명세
    ├── 피드백반영/                    # 일자별 변경이력, 피드백 반영 현황
    ├── 최종점검/                      # 서버 실행 가이드, 인수인계 정리, 최종 점검 기록
    └── 최종_산출물/                   # 프론트엔드 산출물 정리 문서
```

**구조상 특징 요약**:
- `frontend/`와 `admin/`은 `data/floorsData.js`, `config/hospital.config.js`,
  `utils/structureGeometry.js`, `utils/alignmentGuides.js`, `components/room/*Icon.jsx`
  등 상당수 파일을 **각자 독립된 사본**으로 갖고 있다 — 완전히 별도 앱으로 분리하는
  과정에서 공통 코드를 패키지로 묶지 않고 그대로 복사했기 때문이다(§12에서 상세 다룸).
- `backend/`는 상태를 두 테이블(`hospital_structure`, `sensor_events`)에만 저장하는
  매우 얇은 계층이다 — 병실/침대/환자 배정 등 세부 구조는 JSON 한 덩어리로 저장하고
  스키마를 강제하지 않는다(§8 참고).

---

## 4. 주요 외부 라이브러리(Dependencies) 도입 목적 및 활용 방식

### 4.1 frontend / admin 공통

| 라이브러리 | 해결하려던 문제 | 초기화·활용 위치 |
|---|---|---|
| **react / react-dom (^19.2.7)** | UI를 선언적으로 구성하고 상태 변화에 따라 효율적으로 재렌더링 | `frontend/src/main.jsx`, `admin/src/main.jsx`의 `ReactDOM.createRoot(...).render(<App/>)` |
| **react-router-dom (^7.18.1)** | frontend만 사용. URL(`/`, `/rooms`, `/logs`, `/settings`)과 화면을 연결하고, 페이지 전환 시 공통 레이아웃(헤더/사이드바)을 다시 그리지 않기 위함(nested route) | 초기화: `frontend/src/main.jsx`의 `<BrowserRouter>`. 라우트 정의: `frontend/src/router/AppRouter.jsx`의 `<Routes><Route element={<MainLayout/>}>...`. 사용: `components/layout/Sidebar/Sidebar.jsx`의 `<NavLink>`(현재 경로와 일치하면 자동으로 `active` 클래스 부여), `components/common/NotificationToast.jsx`의 `useLocation()`(모니터링 화면 여부 판단). admin은 화면이 2개뿐이라 이 라이브러리를 **의도적으로 쓰지 않고** `useState`로 화면 전환(`admin/src/App.jsx`) — 과도한 추상화를 피한 설계 판단 |
| **zustand (^5.0.14)** + **zustand/middleware의 persist** | Redux 대비 적은 보일러플레이트로 전역 상태(병원 구조, 알람, 이력 등)를 관리하고, 별도 백엔드 없이도(2026-07-30 이전) `localStorage`에 자동 영속시키기 위함. 지금도 "구조/이벤트"는 backend가 원본이지만 "알람 확인/해제, 환자 배정, 사용자·알림 설정"은 여전히 이 방식이 유일한 저장소다 | `frontend/src/store/useDashboardStore.js`, `admin/src/store/useAdminStore.js`의 `create(persist((set, get) => ({...}), {name, version, migrate, partialize}))`. 컴포넌트에서는 `useDashboardStore((s) => s.alarms)` 형태의 선택적 구독으로 사용 — 예: `frontend/src/pages/Dashboard.jsx`, `admin/src/pages/AdminPage.jsx` 전역 |
| **lucide-react (^1.24.0)** | 알람 유형별(낙상/호흡이상/움직임없음/센서오류) 아이콘, 메뉴 아이콘 등을 일관된 스타일로 제공 | 거의 모든 컴포넌트에서 개별 import — 예: `components/alarm/AlarmPanel.jsx`의 `TYPE_ICON = { fall: ShieldAlert, breath: HeartPulse, ... }` |
| **Web Audio API** (브라우저 내장, 외부 패키지 아님) | 새 알람 발생 시 사이렌 소리를 재생하되, mp3 등 별도 오디오 파일을 번들에 포함시키지 않기 위해 `AudioContext`/`OscillatorNode`/`GainNode`로 직접 파형을 합성 | `frontend/src/components/common/NotificationToast.jsx`의 `playSiren()` — sawtooth 파형으로 저음↔고음을 오가는 3회 반복 사이렌 패턴을 직접 계산 |

### 4.2 backend

| 라이브러리 | 해결하려던 문제 | 초기화·활용 위치 |
|---|---|---|
| **FastAPI (>=0.115)** | REST API 라우팅, 자동 요청 검증, OpenAPI 문서 자동 생성 | `backend/app/main.py`의 `app = FastAPI(...)`, `app.include_router(hospital.router)` 등. 각 도메인은 `APIRouter`로 분리(`routers/hospital.py`, `routers/events.py`, `routers/uploads.py`) |
| **SQLAlchemy (>=2.0)** | ORM으로 SQLite 테이블을 파이썬 클래스로 정의하고 세션 기반으로 조회/저장 | 엔진/세션: `backend/app/database.py`의 `create_engine`, `sessionmaker`, `get_db()` 의존성. 테이블 정의: `backend/app/models.py`의 `HospitalStructure`, `SensorEvent` |
| **Pydantic (>=2.9)** | HTTP 요청 바디를 타입 안전하게 검증하고, `alarm_type`을 4가지 값(`fall`/`breath`/`inactivity`/`sensor`)으로 강제해 오타/불일치 데이터가 조용히 저장되는 사고를 방지 | `backend/app/schemas.py`의 `SensorEventIn(BaseModel)`(`alarm_type: Literal["fall","breath","inactivity","sensor"]`), `SensorEventOut` |
| **Uvicorn (>=0.32)** | FastAPI 앱을 실제로 구동하는 ASGI 서버, `--reload`로 코드 변경 시 자동 재시작 | 실행 명령 `uvicorn app.main:app --reload --port 8000`(코드 내 초기화 없음 — CLI 실행 시점에만 관여) |
| **python-multipart (>=0.0.12)** | FastAPI가 `multipart/form-data`(이미지 업로드)를 파싱하려면 필수 의존성 | `backend/app/routers/uploads.py`의 `UploadFile = File(...)` 파라미터가 내부적으로 이 패키지를 사용(직접 import는 하지 않음) |

### 4.3 dummy-sensor

| 라이브러리 | 해결하려던 문제 | 활용 위치 |
|---|---|---|
| **requests (>=2.32)** | 표준 라이브러리 `http.client`보다 간결하게 backend에 HTTP 요청(GET/POST)을 보내기 위함 | `dummy-sensor/dummy_sensor.py`의 `fetch_zones()`(`requests.get`), `send_event()`(`requests.post`) |

---

## 5. 데이터 흐름 및 시스템 아키텍처

### 5.1 인증 / 권한

**이 시스템에는 실제 인증(로그인) 기능이 없다.** `frontend/src/pages/SettingsPage.jsx`의
"사용자 및 권한" 탭은 담당자 이름/역할(관리자·수간호사·간호사·요양보호사)을 기록만 하는
**mock CRUD**이며(`useDashboardStore.js`의 `addUser`/`updateUser`/`removeUser`),
실제 로그인 세션이나 권한 검사 로직과 연결되어 있지 않다. backend의 모든 엔드포인트도
인증 없이 열려 있다(§12 기술 부채 참고). API 호출 시 별도 토큰/세션 헤더도 없다.

### 5.2 상태 관리 흐름 — 두 종류의 "원본(source of truth)"

| 데이터 | 원본 위치 | frontend 반영 경로 |
|---|---|---|
| 병원/층/호실/구역/침대 **구조** | backend SQLite(`hospital_structure` 테이블), admin이 편집 | admin이 `PUT /hospital` 저장 → frontend가 `GET /hospital` 3초 폴링 → `receiveHospitalStructureSync` |
| 센서 **이벤트**(낙상 등) | backend SQLite(`sensor_events` 테이블), admin 테스트 알람 또는 dummy-sensor가 생성 | frontend가 `GET /events?since_id=` 1초 폴링 → `triggerAlarm` |
| 활성 알람 확인/해제, 환자 배정/이동, 사용자·알림 설정 | **frontend의 zustand `persist`(localStorage) — backend에 없음** | 없음(이 브라우저 탭에만 존재, §12에서 한계로 명시) |
| admin의 센서 연동 설정(`sensorIntegration`) | **admin의 zustand `persist`(localStorage) — backend에 없음** | 없음(admin 로컬에만 존재) |

### 5.3 요청→응답 흐름 (Sequence Diagram) — "admin이 구조를 편집하면 frontend에 뜨기까지"

```mermaid
sequenceDiagram
    actor Manager as 관리자(admin 사용자)
    participant FloorEditor as admin/FloorEditor.jsx
    participant AdminStore as admin/useAdminStore.js
    participant Sync as admin/backendSync.js
    participant API as backend FastAPI
    participant DB as SQLite
    participant Polling as frontend/useHospitalStructurePolling.js
    participant DashStore as frontend/useDashboardStore.js
    participant UI as frontend/Dashboard.jsx

    Manager->>FloorEditor: 방 그리기 + "저장" 클릭
    FloorEditor->>AdminStore: saveFloorRooms(floorId, rooms, ...)
    AdminStore-->>AdminStore: localStorage에 즉시 persist
    AdminStore-->>Sync: subscribe 콜백 트리거
    Sync->>Sync: schedulePush() — 800ms 디바운스
    Sync->>API: PUT /hospital (hospital 전체 JSON)
    API->>DB: upsert hospital_structure (id="hospital-001")
    API-->>Sync: 200 OK
    Sync->>AdminStore: markBackendSynced()

    loop 3초마다
        Polling->>API: GET /hospital
        API->>DB: SELECT
        API-->>Polling: hospital JSON
        Polling->>DashStore: receiveHospitalStructureSync(data)
        DashStore-->>DashStore: isValidHospitalStructure 검증 후\nmergeHospitalFromAdmin(구조는 admin값, 실시간상태는 기존값 유지)
    end
    DashStore-->>UI: 구독 중인 컴포넌트 자동 리렌더
```

### 5.4 요청→응답 흐름 — "센서 이벤트 발생부터 화면 알람까지"

```mermaid
sequenceDiagram
    participant Sensor as dummy-sensor 또는 admin 테스트알람
    participant API as backend FastAPI (routers/events.py)
    participant DB as SQLite
    participant Polling as frontend/useSensorEventPolling.js
    participant DashStore as frontend/useDashboardStore.js
    participant AlarmPanel as frontend/AlarmPanel.jsx
    participant Toast as frontend/NotificationToast.jsx

    Sensor->>API: POST /events/ingest {floor_id, room_id, zone_id, alarm_type}
    API->>API: Pydantic 검증 (alarm_type이 4종 중 하나인지)
    API->>DB: INSERT sensor_events
    API-->>Sensor: 201 SensorEventOut(id 포함)

    loop 1초마다
        Polling->>API: GET /events?since_id=<lastId>
        API->>DB: SELECT WHERE id > since_id ORDER BY id
        API-->>Polling: SensorEventOut[]
        Polling->>DashStore: triggerAlarm(floorId, roomId, zoneId, type) (이벤트마다)
        DashStore-->>DashStore: zone.status 갱신, alarms/eventLog에 추가,\n중복 알람 가드(zone.status !== "normal"이면 무시)
        Polling->>Polling: lastId 갱신 + localStorage(LAST_EVENT_ID_KEY) 저장
    end
    DashStore-->>AlarmPanel: alarms 구독 → 카드 추가
    DashStore-->>Toast: alarms 구독 → 토스트 팝업 + playSiren()
```

### 5.5 시스템 아키텍처 요약도

```mermaid
graph TD
    subgraph "admin (5174)"
        A1[AdminPage.jsx / FloorEditor.jsx] --> A2[useAdminStore.js]
        A2 --> A3[backendSync.js]
    end
    subgraph "frontend (5173)"
        F1[Dashboard/RoomsManager/LogAnalysis/SettingsPage] --> F2[useDashboardStore.js]
        F3[useHospitalStructurePolling.js] --> F2
        F4[useSensorEventPolling.js] --> F2
    end
    subgraph "backend (8000)"
        B1["/hospital GET·PUT"] --> B3[(SQLite\nhospital_structure)]
        B2["/events/ingest·events·max-id"] --> B4[(SQLite\nsensor_events)]
        B5["/upload/image, /uploads/*"]
    end

    A3 -->|PUT| B1
    F3 -->|GET 3s| B1
    F4 -->|GET 1s| B2
    A1 -->|"POST /events/ingest\n(테스트 알람)"| B2
    A1 -->|POST| B5
```

---

## 6. 핵심 파일 및 비즈니스 로직 설명

프로젝트 전체에서 가장 중요한 파일 5개를 선정했다 — 이 5개를 이해하면 나머지 컴포넌트/
페이지는 대부분 "이 파일들이 제공하는 데이터를 그리기만 하는" 얇은 레이어라는 것을 알 수 있다.

### 6.1 `frontend/src/store/useDashboardStore.js` — ★가장 중요한 파일★

이 앱의 **모든 상태와 모든 비즈니스 로직**이 모이는 곳이다. 컴포넌트는 화면을 그리는
역할만 하고, "알람이 발생하면 무슨 일이 일어나야 하는가", "환자를 이동시키면 무엇이
바뀌어야 하는가" 같은 규칙은 전부 여기 함수(액션)로 구현되어 있다. `triggerAlarm`,
`resolveAlarm`, `receiveHospitalStructureSync`, `mergeHospitalFromAdmin`이 특히 중요하다
(§7에서 함수별로 상세히 다룬다). **왜 중요한가**: 이 파일을 이해하지 못하면 화면 어디를
고쳐도 "왜 이 데이터가 이렇게 바뀌는지"를 알 수 없다 — 거의 모든 화면 컴포넌트가
`useDashboardStore(selector)`로 이 파일을 구독한다.

### 6.2 `frontend/src/data/floorsData.js` — 도메인 모델의 단일 진실 공급원

병실 종류(`ROOM_TYPES`), 구역 종류(`ZONE_KINDS`), 5색 상태 규칙(`STATUS_META`),
알람 유형(`ALARM_TYPE_LABEL`), 그리고 병실/침대/구역을 실제로 만들고 수정하는 순수
함수(`createDrawnRoom`, `rebuildRoomStructure`, `setBedCount`, `addZoneToRoom`,
`removeZoneFromRoom`)를 정의한다. **왜 중요한가**: 이 파일의 함수 시그니처(입력→출력)만
유지하면 저장소가 localStorage에서 실제 DB로 바뀌어도 호출부(store, 컴포넌트)는 수정할
필요가 없도록 설계되어 있다 — 실제로 admin이 분리될 때 이 원칙 덕분에 store 로직만
옮기면 됐다. **주의**: `admin/src/data/floorsData.js`에 **거의 동일한 사본**이 있다
(§12 중복 코드).

### 6.3 `admin/src/backendSync.js` — admin과 backend를 잇는 유일한 다리

`useAdminStore.subscribe(schedulePush)`로 store의 모든 변경을 감지해 800ms 디바운스
후 `PUT /hospital`로 전체 구조를 통째로 전송한다. 앱 시작 시에는 반대로 `GET /hospital`을
먼저 호출해 backend에 이미 저장된 구조가 있으면 그것으로 로컬 상태를 덮어쓴다.
**왜 중요한가**: admin의 모든 편집 기능(FloorEditor, HospitalInfoCard, FloorManager 등)은
이 파일의 존재를 전혀 모른다 — 그냥 `useAdminStore`의 액션만 호출할 뿐이고, 실제 서버
동기화는 이 파일이 `subscribe`로 "몰래" 가로채 처리한다(관찰자 패턴). 이 파일이 없으면
admin의 모든 편집은 admin 브라우저 밖으로 절대 나가지 못한다.

### 6.4 `backend/app/routers/events.py` + `backend/app/models.py`/`schemas.py` — 센서 이벤트 파이프라인의 핵심

`POST /events/ingest`(적재) → `GET /events?since_id=`(증분 조회) → `GET /events/max-id`
(커서 검증용) 3개 엔드포인트가 이 시스템에서 "실시간성"을 만드는 유일한 경로다.
`schemas.py`의 `AlarmType = Literal[...]`이 잘못된 값이 DB에 들어가는 것을 원천 차단하는
게이트키퍼 역할을 한다. **왜 중요한가**: dummy-sensor, admin 테스트 알람, 그리고 향후
실제 mmWave 센서 게이트웨이까지 — "센서가 뭔가를 감지했다"는 사실이 frontend에 알람으로
뜨기까지 반드시 거치는 유일한 통로가 이 3개 엔드포인트다.

### 6.5 `frontend/src/hooks/useSensorEventPolling.js` + `useHospitalStructurePolling.js` — backend와 frontend를 잇는 유일한 다리

`frontend/src/App.jsx`에서 앱 전역에 걸쳐 항상 실행되는 두 훅. `useSensorEventPolling`은
1초마다 새 센서 이벤트를 가져와 `triggerAlarm`을 호출하고, `useHospitalStructurePolling`은
3초마다 구조 변경을 가져와 `receiveHospitalStructureSync`를 호출한다. **왜 중요한가**:
6.3의 `backendSync.js`가 admin→backend 방향이라면, 이 두 훅은 backend→frontend 방향의
유일한 통로다 — 이 두 훅이 없으면 frontend는 최초 로드 시점의 localStorage 스냅샷에서
영원히 멈춰 있게 된다. 둘 다 연속 3회 실패 시 `markBackendUnreachable()`을 호출해
`connectionStatus`를 갱신하므로, `ConnectionBanner`/`SystemStatus` 등 연결 상태를
보여주는 모든 UI가 이 두 훅의 실패 감지에 의존한다.

### 6.6 파일 간 연관 관계 요약

```mermaid
graph LR
    floorsData["data/floorsData.js\n(도메인 모델)"] --> DashStore["store/useDashboardStore.js\n(★상태+로직★)"]
    DashStore --> Pages["pages/*.jsx\n(Dashboard/RoomsManager/LogAnalysis)"]
    Polling1["hooks/useSensorEventPolling.js"] -->|triggerAlarm| DashStore
    Polling2["hooks/useHospitalStructurePolling.js"] -->|receiveHospitalStructureSync| DashStore
    Polling1 -->|"GET /events"| BackendAPI["backend FastAPI"]
    Polling2 -->|"GET /hospital"| BackendAPI

    AdminStore["admin/useAdminStore.js"] --> AdminPages["admin/pages/*.jsx"]
    AdminSync["admin/backendSync.js"] -->|subscribe| AdminStore
    AdminSync -->|"PUT/GET /hospital"| BackendAPI

    BackendAPI --> BackendModels["backend/models.py + schemas.py"]
    BackendModels --> SQLite[("SQLite")]
```

---

## 7. 주요 함수(Functions) 및 메서드 명세

### 7.1 `frontend/src/store/useDashboardStore.js` — 실시간 관제 로직

| 함수 | 파라미터 | 반환값 | 목적 | Caller | Callee |
|---|---|---|---|---|---|
| `triggerAlarm(floorId, roomId, zoneId, type)` | 위치 3개 + 알람유형(`'fall'\|'breath'\|'inactivity'\|'sensor'`) | 없음(상태만 변경) | 알람 발생 — zone 상태 갱신, 알람/이력 추가, 중복 가드, 알람 우선순위로 화면 층 전환 | `hooks/useSensorEventPolling.js`의 `poll()`(이벤트마다) | `findRoom`, `findBedByZone`, `cloneHospital`, `resolveAlarmTypeLabel`, `worstStatus`, `addAlarm`, `logOccurredEvent` (모두 같은 파일 내부 헬퍼) |
| `resolveAlarm(alarmId, resolution)` | 알람id, `'confirmed'\|'false_alarm'` | 없음 | 알람 해제 — zone을 `normal`로, 오탐이면 `sensorErrorCount` 누적 | `components/alarm/AlarmPanel.jsx`, `pages/LogAnalysis.jsx`(`AlarmsTab`), `resolveAllForRoom`(자기 자신을 반복 호출) | `cloneHospital`, `findRoom`, `worstStatus`, `removeAlarm`, `logResolvedEvent` |
| `resolveAllForRoom(floorId, roomId, resolution)` | 위치 2개, resolution | 없음 | 한 방/구역의 활성 알람 전체 일괄 처리 | `pages/RoomsManager.jsx` | `get().alarms` 필터 후 각 항목에 `get().resolveAlarm(...)` 호출 |
| `ackAlarm(alarmId)` | 알람id | 없음 | 알람 "확인" 표시만(처리완료와 별개) | `pages/LogAnalysis.jsx`(`AlarmsTab`) | 없음(단순 `map`) |
| `receiveHospitalStructureSync(adminHospital)` | admin이 저장한 hospital 스냅샷(JSON) | 없음 | backend에서 받은 구조를 검증 후 반영, 삭제된 방을 가리키는 알람 정리 | `hooks/useHospitalStructurePolling.js`의 `poll()` | `isValidHospitalStructure`, `mergeHospitalFromAdmin` |
| `mergeHospitalFromAdmin(current, incoming)` | 현재 hospital, admin hospital | 병합된 hospital 객체 | "구조는 admin 값, 실시간 상태(알람/환자배정)는 기존 값 유지" 원칙으로 병합 | `receiveHospitalStructureSync`(내부 호출) | `countBeds` |
| `updateBedPatient(floorId, roomId, bedId, patch)` | 위치 3개, `patch`(환자 정보 객체 또는 `null`=퇴실) | 없음 | 환자 배정/수정/퇴실. 퇴실 시 해당 zone의 진행 중 알람을 "이상탐지"로 재라벨 | `components/patient/BedEditForm.jsx` | `cloneHospital`, `findRoom`, `relabelAlarmsForVacatedZone`, `uid` |
| `movePatient(fromFloorId, fromRoomId, fromBedId, toFloorId, toRoomId, toBedId)` | 출발/도착 위치 6개 | 없음 | 환자를 다른 병상으로 이동(대상이 공석일 때만) | `pages/RoomsManager.jsx`의 `confirmMove` | `cloneHospital`, `findRoom`, `relabelAlarmsForVacatedZone` |
| `toggleRoomHighRisk(floorId, roomId)` | 위치 2개 | 없음 | 병실 단위 "고위험" 수동 지정 토글 | `pages/RoomsManager.jsx` | `cloneHospital`, `findRoom` |
| `removeZoneFromRoom(floorId, roomId, zoneId)` | 위치 3개 | 없음 | 공석 침대(또는 부속 구역) 하나 삭제 | `pages/RoomsManager.jsx`(공석 침대 삭제 버튼) | `cloneHospital`, `findRoom`, `data/floorsData.js`의 `removeZoneFromRoom`(동명 함수, import 시 `applyRemoveZone`로 별칭) |
| `markBackendReachable()` / `markBackendUnreachable()` | 없음 | 없음 | `connectionStatus`를 실제 폴링 성공/실패로 갱신 | `useSensorEventPolling.js`, `useHospitalStructurePolling.js`, `SettingsPage.jsx`, `SystemStatus.jsx` | 없음 |

### 7.2 `frontend/src/data/floorsData.js` — 도메인 모델 헬퍼(순수 함수)

| 함수 | 파라미터 | 반환값 | 목적 | Caller |
|---|---|---|---|---|
| `worstStatus(zones)` | zone 배열 | 가장 위급한 상태 키(문자열) | 방의 대표 상태를 zone들 중 최악 상태로 계산 | `useDashboardStore.js`의 `triggerAlarm`/`resolveAlarm` |
| `resolveAlarmTypeLabel(type, bed)` | 알람유형, bed 객체 | 표시용 라벨 문자열 | 공석 침대면 "이상탐지"로, 아니면 정상 라벨로 변환 | `triggerAlarm` |
| `rebuildRoomStructure(room)` | room 객체 | 갱신된 room | 병상 수/방 유형이 바뀔 때 zones/sensors 재계산(기존 배정/부속존 유지) | `admin/components/editor/RoomProperty.jsx`, `setBedCount`(내부 호출) |
| `setBedCount(room, count)` | room, 목표 병상 수 | 갱신된 room | 병상 수 증감(최소 1개) | `admin/components/editor/RoomProperty.jsx` |
| `addZoneToRoom(room, kind)` | room, `'bed'\|'toilet'\|'shower'` | 갱신된 room | 침대 외 부속 구역(화장실/샤워장) 추가 | `admin/components/editor/RoomProperty.jsx` |
| `removeZoneFromRoom(room, zoneId)` | room, zoneId | 갱신된(또는 변경 없는) room | 존 삭제 — 환자 배정 침대/마지막 침대는 보호 | `useDashboardStore.js`의 동명 액션(래핑), `RoomsManager.jsx` |
| `createDrawnRoom(id, roomNo, polygon, type)` | 새 방 id/번호/좌표/유형 | 새 room 객체 | Floor Editor에서 캔버스 드래그로 방을 그릴 때 방 생성 | `admin/components/editor/EditorCanvas.jsx` |
| `buildSeedRooms(floorId)` | `'1F'\|'2F'\|'3F'` | room 배열 | 최초 실행 시 층별 데모 데이터 생성 | `frontend`/`admin`의 `config/hospital.config.js` |

### 7.3 폴링 훅 (`frontend/src/hooks/`)

| 함수 | 파라미터 | 반환값 | 목적 | 내부 호출 |
|---|---|---|---|---|
| `useSensorEventPolling(intervalMs=1000)` | 폴링 간격(ms) | 없음(부수효과 훅) | 1초마다 `GET /events?since_id=`로 새 이벤트를 가져와 `triggerAlarm` 호출, 마운트 시 `GET /events/max-id`로 커서 정합성 검증 | `useDashboardStore.getState().triggerAlarm/markBackendReachable/markBackendUnreachable` |
| `useHospitalStructurePolling(intervalMs=3000)` | 폴링 간격(ms) | 없음 | 3초마다 `GET /hospital`로 구조를 가져와 `receiveHospitalStructureSync` 호출 | `useDashboardStore.getState().receiveHospitalStructureSync/markBackendReachable/markBackendUnreachable` |

두 훅 모두 `frontend/src/App.jsx`에서 컴포넌트 트리 최상단에 등록되어(`useHospitalStructurePolling(); useSensorEventPolling();`) 어떤 페이지에 있든 항상 실행된다.

### 7.4 `admin/src/backendSync.js` — 구조 저장 파이프라인

| 함수 | 파라미터 | 반환값 | 목적 | Caller | Callee |
|---|---|---|---|---|---|
| `pushHospitalToBackend()` | 없음(모듈 스코프에서 `useAdminStore.getState()` 직접 참조) | `Promise<void>` | 현재 hospital 전체를 `PUT /hospital`로 전송, 성공/실패를 store에 반영 | `schedulePush()`의 `setTimeout` 콜백 | `useAdminStore.getState().markBackendSyncing/markBackendSynced/markBackendSyncFailed` |
| `schedulePush()` | 없음 | 없음 | 800ms 디바운스 타이머 등록(연속 편집 시 매번 PUT하지 않도록) | `useAdminStore.subscribe(schedulePush)`(모든 상태 변경마다) | `pushHospitalToBackend` |
| `loadHospitalFromBackend()` | 없음 | `Promise<void>` | 앱 시작 시 1회, backend에 저장된 구조가 있으면 로컬 상태를 그것으로 교체 | 모듈 최상단(파일 로드 시 즉시 실행) | `useAdminStore.getState().setHospital` |

### 7.5 `admin/src/store/useAdminStore.js` — 구조 편집 액션

| 함수 | 파라미터 | 반환값 | 목적 | Caller |
|---|---|---|---|---|
| `setHospital(updater)` | 함수 또는 patch 객체 | 없음 | hospital 전체(또는 일부) 갱신 — 범용 setter | `FloorEditor.jsx`(층 이름 변경), `components/hospital/*` |
| `addFloor(name)` | 층 이름(선택) | 새 floor id | 층 추가 | `components/hospital/FloorManager.jsx` |
| `removeFloor(floorId)` | floor id | 없음 | 층 삭제 | `components/hospital/FloorManager.jsx` |
| `saveFloorRooms(floorId, rooms, floorMapPatch, walls, doors, structures)` | 층 id + 편집 결과 5종 | 없음 | Floor Editor의 "저장" — 초안 상태를 store에 커밋 | `pages/FloorEditor.jsx`의 `saveFloor()` |
| `updateZoneDeviceId(floorId, roomId, zoneId, deviceId)` | 위치 3개 + 기기ID | 없음 | 구역-센서 기기 매핑 | `pages/AdminPage.jsx`("데이터" 탭) |

### 7.6 backend 라우터 핸들러

| 함수 | 위치 | HTTP | 파라미터 | 반환값 | Caller(호출하는 프론트 코드) |
|---|---|---|---|---|---|
| `get_hospital(response, db)` | `routers/hospital.py` | `GET /hospital` | 없음(Depends로 db 세션) | 저장된 hospital JSON 또는 204 | `useHospitalStructurePolling.js`, `admin/backendSync.js`의 `loadHospitalFromBackend` |
| `put_hospital(payload, db)` | `routers/hospital.py` | `PUT /hospital` | `payload: dict`(hospital 전체) | 저장된 데이터 그대로 | `admin/backendSync.js`의 `pushHospitalToBackend` |
| `ingest_event(payload, db)` | `routers/events.py` | `POST /events/ingest` | `SensorEventIn`(floor/room/zone id + alarm_type) | `SensorEventOut`(id 포함) | `admin/pages/AdminPage.jsx`의 `sendTestAlarm`, `dummy-sensor/dummy_sensor.py`의 `send_event` |
| `list_events(since_id, limit, db)` | `routers/events.py` | `GET /events` | 쿼리파라미터 `since_id`(기본0), `limit`(기본50) | `SensorEventOut[]` | `useSensorEventPolling.js`의 `poll()` |
| `get_max_event_id(db)` | `routers/events.py` | `GET /events/max-id` | 없음 | `{max_id: number}` | `useSensorEventPolling.js`의 `syncCursorWithBackend()` |
| `upload_image(file)` | `routers/uploads.py` | `POST /upload/image` | `UploadFile`(multipart) | `{url: string}` | `admin/utils/uploadImage.js`의 `uploadImageToBackend` |
| `health()` | `main.py` | `GET /health` | 없음 | `{status:"ok"}` 또는 503 | `SettingsPage.jsx`, `SystemStatus.jsx`(둘 다 "지금 재확인" 클릭 시) |

---

## 8. 주요 변수 및 데이터 구조(상태 관리)

### 8.1 도메인 모델 계층 구조

```mermaid
classDiagram
    class Hospital {
        id, name, address, phone, email, manager
        beds: number
        logo: string|null
        buildings: Building[]
        floors: Floor[]
    }
    class Floor {
        id, name
        floorMap: FloorMap
        rooms: Room[]
        walls: Wall[]
        doors: Door[]
        structures: Structure[]
    }
    class Room {
        id, roomNo, type
        polygon: number[][]  "0~1 정규화 좌표"
        beds: Bed[]
        zones: Zone[]
        status: RoomStatus
        isHighRiskRoom: boolean
    }
    class Bed {
        id, label, zoneId
        patient: Patient|null
    }
    class Patient {
        id, age, history, currentSymptom
        fallCount: number
        breathCount: number
        "※ 실명/개인식별정보 없음"
    }
    class Zone {
        id, label, kind "bed|toilet|shower|area"
        status: "normal|inactive|warning|danger|sensor|unmonitored"
        alarmType: string|null
        sensorErrorCount: number
        deviceId: string
    }
    Hospital "1" --> "*" Floor
    Floor "1" --> "*" Room
    Room "1" --> "*" Bed
    Room "1" --> "*" Zone
    Bed "0..1" --> "0..1" Patient
    Bed "1" --> "1" Zone : zoneId로 연결
```

### 8.2 `frontend`의 zustand 전역 상태(`useDashboardStore`) 트리

```
useDashboardStore
├── hospital: Hospital (위 계층 구조, §5.2 기준 backend가 구조 부분의 원본)
├── selectedFloorId / secondaryFloorId: string|null   # 모니터링 화면에 나란히 보여줄 층 2개
├── connectionStatus: "connected" | "disconnected"     # 폴링 성공/연속 3회 실패로 갱신
├── alarms: Alarm[]        # 활성(미해제) 알람 — {id, floorId, roomId, zoneId, type, typeLabel, time, acked, ...}
├── eventLog: EventLogEntry[]  # 발생+해제 이력(최대 300건) — alarm 필드 + {action:"occurred"|"resolved", resolution}
├── users: User[]          # {id, name, role, email} — mock, 인증과 무관
└── notificationSettings: { popup: boolean, sound: boolean }
```
`partialize`(persist 옵션)로 `hospital/selectedFloorId/secondaryFloorId/alarms/eventLog/users/notificationSettings`만 `localStorage["shcd-dashboard-v2"]`에 저장된다(`connectionStatus`는 세션성 값이라 제외).

### 8.3 `admin`의 zustand 전역 상태(`useAdminStore`) 트리

```
useAdminStore
├── hospital: Hospital            # admin이 이 값의 "구조" 원본을 가짐(§5.2)
├── sensorIntegration: { protocol, host, port, apiKey, autoReconnect }  # 레이더 게이트웨이 연동 설정(가상)
└── backendSyncStatus: "idle" | "syncing" | "synced" | "error"          # backendSync.js가 실시간 갱신, persist 대상 아님
```
`localStorage["shcd-admin-v1"]`에 `hospital`/`sensorIntegration`만 저장.

### 8.4 backend ORM 모델 (`backend/app/models.py`)

| 모델 | 테이블 | 컬럼 | 비고 |
|---|---|---|---|
| `HospitalStructure` | `hospital_structure` | `id`(PK, 고정값 `"hospital-001"`), `data`(JSON, hospital 전체), `updated_at` | **단일 행만 유지**되는 upsert 테이블 — 병실/침대 세부 스키마를 DB 컬럼으로 쪼개지 않고 프론트의 구조를 그대로 JSON 저장 |
| `SensorEvent` | `sensor_events` | `id`(PK, autoincrement), `floor_id`, `room_id`, `zone_id`, `alarm_type`, `created_at`(index) | `id` 오름차순이 곧 발생 순서 — `since_id` 증분 폴링의 기준 |

### 8.5 backend Pydantic 스키마 (`backend/app/schemas.py`)

| 스키마 | 필드 | 용도 |
|---|---|---|
| `AlarmType`(타입 별칭) | `Literal["fall","breath","inactivity","sensor"]` | 잘못된 알람 유형이 저장되는 것을 API 계층에서 원천 차단 |
| `SensorEventIn` | `floor_id: str, room_id: str, zone_id: str, alarm_type: AlarmType` | `POST /events/ingest` 요청 바디 검증 |
| `SensorEventOut` | `id, floor_id, room_id, zone_id, alarm_type, created_at` | 응답 직렬화(`from_attributes=True`로 ORM 객체 그대로 변환) |

### 8.6 localStorage 키 정리

| 키 | 소유 앱 | 내용 | 정의 위치 |
|---|---|---|---|
| `shcd-dashboard-v2` | frontend | §8.2 전체 상태(persist) | `store/useDashboardStore.js`(`name` 옵션) |
| `shcd-admin-v1` | admin | §8.3 전체 상태(persist) | `store/useAdminStore.js`(`name` 옵션) |
| `shcd-last-event-id` | frontend | 마지막으로 처리한 센서 이벤트 id(폴링 커서) | `constants/storageKeys.js`의 `LAST_EVENT_ID_KEY`, 사용처 `hooks/useSensorEventPolling.js` |
| `theme` | frontend | `"dark"\|"light"` | `themes/ThemeProvider.jsx` |

### 8.7 상태 전달 방식

- **zustand selector 구독**: 컴포넌트는 `useDashboardStore((s) => s.alarms)`처럼 필요한 조각만 구독한다 — 다른 필드가 바뀌어도 리렌더되지 않는다(성능 최적화이자 관례).
- **`get()`을 통한 액션 간 호출**: `resolveAllForRoom`처럼 액션 내부에서 다른 액션을 호출할 때는 `get().resolveAlarm(...)` 형태로 스토어 인스턴스를 직접 참조한다(React 훅이 아닌 순수 함수 컨텍스트이므로).
- **Context API는 테마에만 사용**: 전역 데이터는 전부 zustand이고, React Context(`themes/ThemeContext.js`)는 다크/라이트 테마 값 전달에만 쓰인다 — 목적이 다른 두 메커니즘을 섞지 않은 설계.
- **admin ↔ frontend 간에는 상태를 직접 전달하지 않는다** — 반드시 backend를 통해 JSON 스냅샷을 주고받는다(§5).

---

## 9. API 연계 구조

| # | Method & URL | 설명 | Request Body | Response | 백엔드 핸들러 | 프론트 호출 위치 |
|---|---|---|---|---|---|---|
| 1 | `GET /hospital` | 저장된 병원 구조 조회 | - | `200` hospital JSON, 또는 `204`(없음) | `backend/app/routers/hospital.py::get_hospital` | `frontend/src/hooks/useHospitalStructurePolling.js`(3초 폴링), `admin/src/backendSync.js::loadHospitalFromBackend`(1회) |
| 2 | `PUT /hospital` | 병원 구조 전체 저장(upsert) | hospital 전체 JSON(자유 형식) | 저장된 데이터 그대로 | `backend/app/routers/hospital.py::put_hospital` | `admin/src/backendSync.js::pushHospitalToBackend`(800ms 디바운스) |
| 3 | `POST /events/ingest` | 센서 이벤트 1건 적재 | `{floor_id, room_id, zone_id, alarm_type}` | `201` `SensorEventOut` | `backend/app/routers/events.py::ingest_event` | `admin/src/pages/AdminPage.jsx::sendTestAlarm`, `dummy-sensor/dummy_sensor.py::send_event` |
| 4 | `GET /events?since_id=&limit=` | 특정 id 이후 이벤트 목록(오름차순) | 쿼리: `since_id`(기본0), `limit`(기본50) | `SensorEventOut[]` | `backend/app/routers/events.py::list_events` | `frontend/src/hooks/useSensorEventPolling.js`(1초 폴링) |
| 5 | `GET /events/max-id` | 현재 저장된 최대 이벤트 id | - | `{max_id: number}` | `backend/app/routers/events.py::get_max_event_id` | `frontend/src/hooks/useSensorEventPolling.js::syncCursorWithBackend`(마운트 시 1회) |
| 6 | `POST /upload/image` | 평면도/로고 이미지 업로드 | `multipart/form-data`(`file`) | `{url: "/uploads/<uuid>.ext"}` | `backend/app/routers/uploads.py::upload_image` | `admin/src/utils/uploadImage.js::uploadImageToBackend` (호출부: `components/hospital/LogoUploader.jsx`, `FloorManager.jsx`) |
| 7 | `GET /uploads/{filename}` | 업로드된 이미지 정적 서빙 | - | 이미지 바이너리 | `backend/app/main.py`의 `app.mount("/uploads", StaticFiles(...))` | `<img src>`로 frontend/admin 양쪽에서 직접 참조(평면도/로고 표시) |
| 8 | `GET /health` | 서버+DB 헬스체크 | - | `200 {status:"ok"}` 또는 `503` | `backend/app/main.py::health` | `frontend/src/pages/SettingsPage.jsx::handleRecheckConnection`, `frontend/src/components/dashboard/SystemStatus.jsx::recheckConnection` |

**공통 규칙**:
- 모든 API는 `import.meta.env.VITE_API_URL || "http://localhost:8000"`을 기준으로 호출된다(각 파일 상단에 `const API_URL = ...`로 반복 정의됨 — 공용 API 클라이언트 모듈은 없음, §12).
- 인증 헤더/토큰 없음(§5.1).
- 에러 처리 패턴: 대부분 `try { fetch } catch { markBackendUnreachable() 또는 조용히 무시 }` — 폴링류는 연속 3회 실패까지는 사용자에게 알리지 않고 재시도한다.

---

## 10. 기능별 코드 구성 및 수정 포인트

### 10.1 실시간 알람 발생/확인/해제

| 항목 | 내용 |
|---|---|
| 관련 프론트엔드 파일 | `store/useDashboardStore.js`(`triggerAlarm`/`resolveAlarm`/`ackAlarm`/`resolveAllForRoom`), `components/alarm/AlarmPanel.jsx`, `components/common/NotificationToast.jsx`, `pages/LogAnalysis.jsx`(`AlarmsTab`), `pages/RoomsManager.jsx`(방 단위 일괄 처리) |
| 관련 백엔드 파일 | 없음(§12 — 확인/해제는 backend에 저장되지 않음, frontend localStorage에만 존재) |
| 함께 변경해야 하는 파일 | 알람 유형을 추가/변경하면 **4곳을 동시에** 고쳐야 한다: `frontend/src/data/floorsData.js`의 `ALARM_TYPE_LABEL`/`ALARM_TYPE_TO_STATUS`, `admin/src/data/floorsData.js`(동일 사본), `backend/app/schemas.py`의 `AlarmType` Literal, `dummy-sensor/dummy_sensor.py`의 `ALARM_TYPES` 목록. 아이콘 매핑(`TYPE_ICON`)도 `AlarmPanel.jsx`/`LogAnalysis.jsx`/`NotificationToast.jsx`/`AdminPage.jsx` 각각에 개별 정의되어 있어 함께 갱신해야 함 |
| 확장 시 주의사항 | `triggerAlarm`의 중복 가드(`zone.status !== "normal"`이면 무시)는 "이미 처리 중인 구역에 같은/다른 유형 알람이 겹쳐 오면 나중 것을 버린다"는 뜻이다 — 한 구역에서 여러 유형을 동시에 추적해야 하는 요구가 생기면 이 가드부터 재설계해야 한다 |

### 10.2 센서 이벤트 수집 파이프라인 (backend ↔ frontend)

| 항목 | 내용 |
|---|---|
| 관련 프론트엔드 파일 | `hooks/useSensorEventPolling.js`, `constants/storageKeys.js`(`LAST_EVENT_ID_KEY`) |
| 관련 백엔드 파일 | `routers/events.py`, `models.py`(`SensorEvent`), `schemas.py`(`SensorEventIn/Out`) |
| 함께 변경해야 하는 파일 | 이벤트 페이로드에 필드를 추가하려면 `schemas.py`(검증) → `models.py`(컬럼 추가, **DB 파일 재생성 필요** §12) → `useSensorEventPolling.js`의 `triggerAlarm(...)` 호출부 → `useDashboardStore.js`의 `triggerAlarm` 시그니처까지 순서대로 맞춰야 함 |
| 확장 시 주의사항 | `since_id` 증분 폴링 방식이라 DB가 삭제·재생성되면 캐시된 커서(`localStorage`)가 실제 최대 id보다 커질 수 있다 — 이미 `GET /events/max-id`로 이 상황을 감지해 커서를 리셋하는 방어 로직이 있으니(§7.3), 폴링 로직을 바꿀 때 이 방어까지 함께 유지해야 한다 |

### 10.3 병원/층/호실 구조 편집 (Floor Editor)

| 항목 | 내용 |
|---|---|
| 관련 프론트엔드 파일(admin) | `pages/FloorEditor.jsx`, `components/editor/*`(10개 — `EditorCanvas.jsx`가 드래그/리사이즈 중심), `data/floorsData.js`, `utils/structureGeometry.js`, `utils/alignmentGuides.js`, `store/useAdminStore.js`(`saveFloorRooms`) |
| 관련 백엔드 파일 | `routers/hospital.py`(`PUT/GET /hospital`), `backendSync.js`(admin 쪽 동기화 트리거) |
| 함께 변경해야 하는 파일 | 방/구역 데이터 구조(JSON shape)를 바꾸면 `frontend/src/store/useDashboardStore.js`의 `mergeHospitalFromAdmin`/`isValidHospitalStructure`/`cloneHospital`도 함께 고쳐야 한다 — 이 함수들이 admin이 만든 JSON의 필드명을 그대로 가정하고 있기 때문(백엔드는 스키마를 강제하지 않으므로 여기서 어긋나면 조용히 깨진다) |
| 확장 시 주의사항 | `admin/src/utils/structureGeometry.js`와 `alignmentGuides.js`는 **이미 frontend 사본과 갈라졌다**(각각 `EDITOR_GRID_SIZE`/`MIN_DRAWN_ROOM_SIZE`, `MIN_EDGE_GAP`/`oppositeEdgeCoord`/`clampEdgeCoord`가 admin에만 있음 — 실제 `diff` 확인 결과, §12) — 편집 로직은 admin에만 있으므로 이 파일들을 frontend에 옮길 필요는 없지만, "두 사본이 당연히 같다"고 가정하고 한쪽만 고치는 실수를 주의해야 한다 |

### 10.4 평면도/로고 이미지 업로드

| 항목 | 내용 |
|---|---|
| 관련 프론트엔드 파일 | `admin/src/utils/uploadImage.js`, `admin/src/components/hospital/FloorManager.jsx`(평면도), `LogoUploader.jsx`(로고) |
| 관련 백엔드 파일 | `routers/uploads.py`(`POST /upload/image`), `main.py`(`/uploads` StaticFiles mount) |
| 함께 변경해야 하는 파일 | 허용 확장자/용량을 바꾸려면 `routers/uploads.py`의 `ALLOWED_CONTENT_TYPES`/`MAX_UPLOAD_BYTES`만 고치면 되고 프론트 수정은 불필요(서버가 거부하면 `uploadImageToBackend`가 예외를 던지고 호출부가 그대로 사용자에게 보여줌) |
| 확장 시 주의사항 | 업로드된 파일은 삭제 API가 없다 — 평면도를 여러 번 바꿔도 이전 파일이 `backend/uploads/`에 계속 쌓인다(§12) |

### 10.5 환자 배정/이동/퇴실 (호실별 관리)

| 항목 | 내용 |
|---|---|
| 관련 프론트엔드 파일 | `pages/RoomsManager.jsx`, `components/patient/BedEditForm.jsx`, `store/useDashboardStore.js`(`updateBedPatient`/`movePatient`/`relabelAlarmsForVacatedZone`) |
| 관련 백엔드 파일 | 없음 — 환자 배정은 backend에 전혀 저장되지 않는다(§12) |
| 함께 변경해야 하는 파일 | 환자 데이터 필드를 추가하면 `data/floorsData.js`의 `makePatient` 기본값과 `store/useDashboardStore.js`의 `migrate` 함수(구버전 localStorage 데이터 보정 로직)도 함께 손봐야 누락 없이 처리된다 |
| 확장 시 주의사항 | "공석이 되면 진행 중 알람을 이상탐지로 재라벨"하는 규칙(`relabelAlarmsForVacatedZone`)이 `updateBedPatient`(퇴실)와 `movePatient`(이동) **양쪽에 각각** 호출되어 있다 — 세 번째 "환자를 없애는" 액션을 추가하면 이 호출을 빠뜨리기 쉽다 |

### 10.6 테스트 알람 발송 (admin)

| 항목 | 내용 |
|---|---|
| 관련 프론트엔드 파일 | `admin/src/pages/AdminPage.jsx`(`test-alarm` 탭, `sendTestAlarm`) |
| 관련 백엔드 파일 | `routers/events.py`(`POST /events/ingest`) — dummy-sensor와 **동일한 엔드포인트**를 공유 |
| 함께 변경해야 하는 파일 | 없음(단방향 — 이 기능만 위해 별도로 손댈 파일 없음) |
| 확장 시 주의사항 | `effectiveFloorId`/`effectiveRoomId`/`effectiveZoneId` 파생값 패턴(선택값이 유효하지 않으면 매 렌더마다 자동으로 첫 값으로 대체)을 반드시 유지해야 한다 — `useState` 초기값만 쓰면 backend 구조 동기화로 선택값이 사라져도 조용히 전송이 안 되는 버그가 재발한다(2026-07-31 실제로 겪은 문제, `AdminPage.jsx` 주석 참고) |

### 10.7 통계·로그 분석

| 항목 | 내용 |
|---|---|
| 관련 프론트엔드 파일 | `pages/LogAnalysis.jsx`(`StatsTab`), `utils/stats.js`(전체 집계 함수), `components/stats/TrendBarChart.jsx` |
| 관련 백엔드 파일 | 없음 — 전부 frontend `eventLog`(로컬 상태)를 클라이언트에서 실시간 집계 |
| 함께 변경해야 하는 파일 | 새 통계 항목을 추가하면 `utils/stats.js`에 순수 함수를 추가하고 `LogAnalysis.jsx`의 `StatsTab`에서 `useMemo`로 호출·렌더하면 됨(다른 파일 영향 없음 — 잘 분리되어 있음) |
| 확장 시 주의사항 | `eventLog`는 최대 300건까지만 보관(`MAX_LOG`, `useDashboardStore.js`)되므로, 장기 추이 통계가 필요해지면 이 상한부터 재검토해야 한다(현재는 클라이언트 메모리/localStorage 용량 문제로 제한을 둔 것으로 보임) |

### 10.8 설정 — 사용자/알림/서버연결/센서연동

| 항목 | 내용 |
|---|---|
| 관련 프론트엔드 파일 | `frontend/src/pages/SettingsPage.jsx`(사용자·알림·서버연결), `admin/src/pages/AdminPage.jsx`의 "데이터" 탭(센서 연동 — 2026-07-31에 여기로 이관됨) |
| 관련 백엔드 파일 | `GET /health`만 관련(서버연결 재확인) — 사용자/알림/센서연동 설정은 backend에 저장되지 않음 |
| 함께 변경해야 하는 파일 | 없음(각 탭이 독립적) |
| 확장 시 주의사항 | admin의 "연결 테스트" 버튼(`handleTestConnection`)은 **실제로 아무 곳에도 연결하지 않는다** — host/port 입력값이 비어있는지만 확인하는 가짜 테스트다(§12) — 실제 하드웨어 연동 시 반드시 실제 핸드셰이크로 교체해야 함 |

### 10.9 다크모드/테마

| 항목 | 내용 |
|---|---|
| 관련 프론트엔드 파일 | `frontend/src/themes/{ThemeContext.js,ThemeProvider.jsx}`, `hooks/useTheme.js`, `styles/variables.css` |
| 관련 백엔드 파일 | 없음 |
| 함께 변경해야 하는 파일 | 없음 — **admin 앱에는 테마 기능 자체가 없다**(항상 라이트, `admin/src/styles/`에 다크모드 변수 없음) — admin에 다크모드를 추가하려면 이 3개 파일을 admin에도 새로 만들어야 함 |

---

## 11. 핵심 실행 흐름(Call Flow)

### 11.1 전체 부트스트랩 순서

```mermaid
flowchart TD
    Start(["개발자가 4개 프로세스 실행"]) --> BE["backend: uvicorn 기동\nBase.metadata.create_all (테이블 없으면 생성)"]
    BE --> FE["frontend: npm run dev\nmain.jsx → ThemeProvider → App.jsx"]
    BE --> AD["admin: npm run dev\nmain.jsx → backendSync.js import(부수효과) → App.jsx"]

    FE --> FE2["App.jsx: useHospitalStructurePolling() +\nuseSensorEventPolling() 등록"]
    FE2 --> FE3["AppRouter → MainLayout → 첫 페이지(Dashboard) 렌더\n(이 시점 데이터는 localStorage 시드값)"]
    FE3 --> FE4["최초 폴링 실행 → GET /hospital, GET /events/max-id\n→ 성공 시 실제 backend 데이터로 갱신"]

    AD --> AD2["backendSync.js: loadHospitalFromBackend()\nGET /hospital 로 기존 구조 있으면 즉시 교체"]
    AD2 --> AD3["useAdminStore.subscribe(schedulePush) 등록\n(이 시점부터 모든 변경이 감시됨)"]
    AD3 --> AD4["App.jsx → AdminPage 렌더"]
```

### 11.2 Call Flow A — "센서 이벤트 발생 → 화면에 알람 표시"(자동, 주기적)

1. `dummy-sensor/dummy_sensor.py::main()`의 while 루프가 3초마다 확률적으로 `send_event()` 호출
2. `send_event()` → `POST /events/ingest` (또는 admin의 `AdminPage.jsx::sendTestAlarm`이 사용자 클릭으로 같은 엔드포인트 호출)
3. `backend/app/routers/events.py::ingest_event()` → Pydantic이 `alarm_type` 검증 → `SensorEvent` row INSERT → id 포함해 응답
4. (최대 1초 후) `frontend/src/hooks/useSensorEventPolling.js::poll()`이 `GET /events?since_id=<lastId>` 호출
5. 응답받은 각 이벤트에 대해 `useDashboardStore.getState().triggerAlarm(floor_id, room_id, zone_id, alarm_type)` 호출
6. `triggerAlarm` 내부: `findRoom`으로 방 찾기 → 이미 알람 중이면 무시(가드) → `zone.status`/`room.status.room` 갱신 → `alarms`/`eventLog`에 항목 추가 → 필요 시 `selectedFloorId`/`secondaryFloorId` 전환
7. zustand의 상태 변경이 구독 중인 모든 컴포넌트를 리렌더 — `AlarmPanel.jsx`(카드 추가), `FloorCanvas.jsx`→`RoomOverlay.jsx`(방 색상 변경), `NotificationToast.jsx`(신규 알람 감지 → 토스트 + `playSiren()`), `EventTimeline.jsx`(이력 추가)
8. `lastIdRef`/`localStorage[LAST_EVENT_ID_KEY]` 갱신 — 다음 폴링부터 이 이벤트는 다시 오지 않음

### 11.3 Call Flow B — "간호사가 알람을 확인 완료 처리"(순수 프론트, 백엔드 미관여)

1. 사용자가 `AlarmPanel.jsx`(또는 `LogAnalysis.jsx`의 `AlarmsTab`)에서 "확인 완료" 버튼 클릭
2. `onClick={() => resolveAlarm(alarm.id, "confirmed")}` → `useDashboardStore.js::resolveAlarm()` 실행
3. 해당 zone의 `status`를 `"normal"`로, `room.status.room`을 `worstStatus()`로 재계산
4. `alarms`에서 제거(`removeAlarm`), `eventLog`에 `"resolved"` 항목 추가(`logResolvedEvent`)
5. zustand `persist` 미들웨어가 자동으로 `localStorage["shcd-dashboard-v2"]`에 즉시 저장
6. 구독 중인 `AlarmPanel`(카드 사라짐), `FloorCanvas`(방 색상이 정상으로 복귀), `LogAnalysis`의 통계 탭(다음 렌더 시 재집계)이 리렌더
7. **백엔드에는 아무 것도 전송되지 않는다** — 다른 워크스테이션에서 같은 화면을 보고 있어도 이 처리는 반영되지 않는다(§12)

### 11.4 Call Flow C — "관리자가 Floor Editor에서 방을 그리고 저장"

1. `admin/src/components/editor/EditorCanvas.jsx`에서 마우스 드래그로 사각형 영역 지정
2. 드래그 종료 시 `data/floorsData.js::createDrawnRoom(id, roomNo, polygon, drawMode)` 호출 → 새 room 객체 생성
3. `FloorEditor.jsx`의 로컬 `rooms` state(초안, 아직 store에 반영 안 됨)에 추가 — `setRooms`
4. 사용자가 "저장" 버튼 클릭 → `FloorEditor.jsx::saveFloor()` → `useAdminStore.js::saveFloorRooms(floorId, rooms, ..., walls, doors, structures)` 호출
5. `useAdminStore`의 `hospital.floors`가 갱신되고, `persist` 미들웨어가 `localStorage["shcd-admin-v1"]`에 저장
6. `admin/src/backendSync.js`의 `useAdminStore.subscribe(schedulePush)` 콜백이 트리거 → `schedulePush()`가 800ms 타이머 설정
7. 800ms 후(그 사이 추가 변경이 없다면) `pushHospitalToBackend()` 실행 → `markBackendSyncing()` → `PUT /hospital`
8. 백엔드 응답 성공 시 `markBackendSynced()` → `FloorEditor.jsx`/`SaveHospitalButton.jsx`의 동기화 상태 배지가 "서버에 저장됨"으로 갱신
9. (최대 3초 후) frontend의 `useHospitalStructurePolling.js`가 `GET /hospital`로 이 변경을 감지 → `receiveHospitalStructureSync` → `mergeHospitalFromAdmin`으로 병합 → 모니터링 화면에 새 방이 나타남

---

## 12. 확인된 버그 및 유지보수 시 주의사항

### 12.1 하드코딩된 부분

| 위치 | 내용 | 영향 |
|---|---|---|
| `backend/app/routers/hospital.py`의 `HOSPITAL_ID = "hospital-001"` | 병원 구조 테이블이 이 고정 id 하나만 사용(단일 행 upsert) | **다중 병원 지원이 필요해지면 스키마 전체를 다시 설계해야 한다** — 지금은 "병원 하나"만 전제한 구조 |
| `API_URL` 정의 반복 | `import.meta.env.VITE_API_URL \|\| "http://localhost:8000"`이 `useSensorEventPolling.js`, `useHospitalStructurePolling.js`, `SettingsPage.jsx`, `SystemStatus.jsx`, `admin/backendSync.js`, `admin/utils/uploadImage.js`, `admin/AdminPage.jsx` 등 **7곳 이상에 개별 정의**됨(공용 API 클라이언트 모듈 없음) | 배포 시 API 도메인 관련 로직(재시도, 공통 헤더, 인증 추가 등)을 넣으려면 이 모든 파일을 일일이 고쳐야 함 |
| `dummy-sensor/dummy_sensor.py`의 `FALLBACK_ZONES` | backend에 구조가 없을 때 쓰는 하드코딩된 room/zone id 목록 — frontend 시드 데이터(`buildSeedRooms`)의 실제 id와 **문자열이 정확히 일치**해야 동작 | 시드 데이터의 방 id를 바꾸면 이 목록도 함께 고쳐야 조용히 깨지지 않는다(과거 실제로 불일치로 알람이 안 뜨는 사고가 있었음, 코드 주석에 기록됨) |
| `frontend/src/store/useDashboardStore.js`의 `buildInitialUsers()` | 가상 사용자 3명이 하드코딩(김관리/박수간/이당직) | 데모용으로 의도된 것이나, 실제 배포 전 반드시 실제 사용자 관리(인증 연동)로 교체 필요 |
| `backend/app/config.py`의 `CORS_ORIGINS` 기본값 | `localhost:5173/5174`만 하드코딩 | 배포 환경에서는 `CORS_ORIGINS` 환경변수를 반드시 설정해야 함(§2.3) — 안 하면 프로덕션 도메인에서 API 호출이 전부 CORS 에러로 막힘 |

### 12.2 기술적 부채

1. **frontend/admin 코드 중복이 이미 실제로 갈라지기 시작했다.** `data/floorsData.js`, `config/hospital.config.js`는 (현재 시점 기준) 두 앱에서 byte-for-byte 동일하지만, **`utils/structureGeometry.js`와 `utils/alignmentGuides.js`는 이미 서로 다르다** — admin 쪽에만 `EDITOR_GRID_SIZE`/`MIN_DRAWN_ROOM_SIZE`(structureGeometry.js), `MIN_EDGE_GAP`/`oppositeEdgeCoord`/`clampEdgeCoord`(alignmentGuides.js)가 추가되어 있다(실제 `diff` 명령으로 확인). 두 앱을 공통 패키지(예: 워크스페이스 + 공유 패키지)로 묶지 않는 한 이런 drift는 계속 누적될 것이다.

2. **백엔드 API에 인증이 전혀 없다.** `GET/PUT /hospital`, `POST /events/ingest`, `POST /upload/image` 전부 네트워크에 접근 가능한 누구나 호출할 수 있다 — 같은 네트워크의 아무나 병원 구조를 통째로 덮어쓰거나 가짜 알람을 무한정 주입할 수 있다. README의 "한계점"에도 명시되어 있으나(사측 협의 예정), 실제 배포 전 최우선으로 다뤄야 할 항목이다.

3. **DB 마이그레이션 도구가 없다.** `models.py`의 컬럼을 바꾸면 `backend/hospital.db`를 삭제하고 재생성해야 한다(Alembic 등 미도입). 센서 이벤트 삭제/정리(retention) 로직도 없어 `sensor_events` 테이블이 무한히 누적된다.

4. **테스트 커버리지가 앱마다 다르다.** `frontend`만 Vitest 테스트가 구성되어 있다(`*.test.js(x)` 파일 다수). **`admin`은 테스트 스크립트/설정 자체가 없고, `backend`도 pytest 등 테스트 코드가 전혀 없다**(실제로 `backend/` 하위에서 `.venv` 내부 라이브러리 자체 테스트 외에는 테스트 파일이 검색되지 않음). 백엔드 라우터 로직(특히 `alarm_type` 검증, `since_id` 필터링 같은 핵심 로직)에 대한 자동 테스트가 없다는 뜻이다.

5. **저장소 루트의 정체불명 `package.json`/`package-lock.json`.** 2026-07-12(가장 초기 커밋 중 하나)에 커밋되어 지금까지 남아 있으며, `workspaces` 필드도 없고 어떤 빌드에도 관여하지 않는다 — 저장소 루트에서 실수로 `npm install`을 한 번 실행한 흔적으로 추정된다. 삭제해도 안전한지 먼저 검증 후 정리 권장.

6. **"실시간 상태"는 여전히 backend에 저장되지 않는다.** 알람 확인/해제(`ackAlarm`/`resolveAlarm`), 환자 배정/이동(`updateBedPatient`/`movePatient`), 사용자·알림 설정 — 전부 frontend 브라우저의 `localStorage`에만 존재한다. **워크스테이션이 2대 이상이면 한쪽에서 알람을 해제해도 다른 쪽 화면에는 반영되지 않는다**(§11.3에서 코드 경로로 확인). 이 부분까지 backend 동기화 범위에 넣을지는 README에도 "팀/사측과 스코프 확인 필요"로 명시된 미결 사항이다.

7. **admin의 "연결 테스트" 버튼은 가짜 테스트다.** `admin/src/pages/AdminPage.jsx::handleTestConnection`은 실제 레이더 게이트웨이에 접속하지 않고 `host`/`port` 입력값이 비어있는지만 확인한 뒤 700ms 후 성공/실패를 흉내낸다 — 실제 하드웨어 연동 담당자가 이 버튼의 "성공" 표시를 실제 연결 성공으로 오인하지 않도록 주의가 필요하며, 실제 연동 시 반드시 진짜 핸드셰이크 로직으로 교체해야 한다.

8. **`GET /events`의 `limit` 파라미터에 상한이 없다.** 클라이언트가 `?limit=999999` 등을 보내면 그대로 처리된다 — 인증도 없는 상태(12.2-2)와 결합하면 대량 조회로 인한 부하 유발 가능성이 있다.

9. **업로드된 이미지가 삭제되지 않는다.** 평면도/로고를 여러 번 교체해도 `backend/uploads/`에 예전 파일이 계속 쌓인다 — 정리(cleanup) 로직이나 참조 카운트가 없다.

### 12.3 향후 기능 추가 시 영향을 받을 가능성이 높은 부분

- **새 알람 유형 추가**: §10.1에서 정리한 대로 최소 4개 파일(`frontend`/`admin`의 `floorsData.js`, `backend/schemas.py`, `dummy_sensor.py`)을 동시에 고쳐야 하며, 그 외에도 아이콘 매핑이 여러 컴포넌트에 흩어져 있어 누락되기 쉽다.
- **인증/로그인 도입**: 공용 API 클라이언트가 없으므로(12.1) 토큰을 붙이려면 `fetch`를 호출하는 모든 파일을 개별적으로 고쳐야 한다 — 이 작업을 시작하기 전에 먼저 API 클라이언트 모듈로 통합하는 리팩터링을 선행하는 것이 안전하다.
- **알람 확인/해제를 backend로 동기화**: `admin/src/store/useAdminStore.js` 상단 주석의 설계 원칙("액션 이름/시그니처는 유지한 채 내부 구현만 로컬→API로 교체")을 그대로 따르면, `useDashboardStore.js`의 `triggerAlarm`/`resolveAlarm`/`ackAlarm` 등의 **호출부(컴포넌트)는 건드리지 않고** 액션 내부 구현만 API 호출로 바꾸는 방식으로 확장 가능하다 — 다만 새 DB 테이블(예: `alarm_state`)과 새 엔드포인트가 먼저 필요하다.
- **다중 병원 지원**: `HOSPITAL_ID` 하드코딩(12.1)과 `hospital_structure` 테이블의 단일 행 설계 자체를 바꿔야 하는 큰 작업이다 — `병원 id별 행`으로 바꾸고 모든 API에 병원 식별자 파라미터를 추가해야 한다.

---

*본 문서는 2026-07-31 기준 `feature/backend-integration-v2` 브랜치(최신 커밋: `9c7cd2c "프로젝트 최종 산출물"`)의 소스 코드를 분석하여 작성되었습니다.*
