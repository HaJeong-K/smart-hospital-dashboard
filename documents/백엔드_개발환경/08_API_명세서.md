# 백엔드 API 명세서

| 항목 | 내용 |
|---|---|
| 대상 시스템 | 스마트요양병원 관제 시스템 — 병원 구조(층/방/평면도) 저장·조회, 센서 이벤트 수신·조회 |
| 기반 서버 | FastAPI (`backend/app/main.py`), 기본 주소 `http://localhost:8000` |
| 프로토콜 | REST API (HTTP), 데이터 형식 JSON |
| 인증 | 없음(개발/데모 단계 — 실배포 전 별도 인증 도입 필요) |
| 문서 버전 기준 | `feature/backend-integration-v2` 브랜치, 2026-07-30 |

이 문서는 화장실 칸(`stall_id`) 기반의 실제 mmWave 센서 벤더 스펙
(`질의응답.txt`, `feature/backend-dummy-integration` 브랜치 참고)과는 **다른
API**를 다룬다 — 이 브랜치는 건물 전체(병실/화장실/복도/공용공간 등)를
`floor_id`/`room_id`/`zone_id` 조합으로 다루는 범용 이벤트 로그 방식이다.

---

## 1. `GET /health` — 헬스체크

| 항목 | 내용 |
|---|---|
| 용도 | 서버가 떠 있는지 확인 |
| 인증 | 불필요 |

**응답 (200 OK)**
```json
{ "status": "ok" }
```

---

## 2. `GET /hospital` — 병원 구조 조회

| 항목 | 내용 |
|---|---|
| 용도 | 관리자 앱이 저장한 병원/층/호실 구조 전체를 가져온다. 메인 대시보드(`frontend/`)가 3초 간격으로 폴링한다(`hooks/useHospitalStructurePolling.js`). |
| 구현 위치 | `backend/app/routers/hospital.py`의 `get_hospital` |

**응답**

| 상태 코드 | 의미 | 발생 조건 |
|---|---|---|
| `200 OK` | 저장된 구조를 그대로 반환 | `hospital_structure` 테이블에 행이 있을 때 |
| `204 No Content` | 본문 없음 | 아직 한 번도 저장된 적이 없을 때(관리자가 구조를 저장하기 전) |

**200 OK 응답 예시** — 구조는 자유 형식 JSON이며, 정확한 필드 구조는
[`03_DB_스키마.md`](03_DB_스키마.md)의 `hospital_structure.data` 설명과
[`../개발환경_빌드_DB스키마_2026-07-30.md`](../개발환경_빌드_DB스키마_2026-07-30.md)의
"5. 데이터 저장구조"를 참고한다. 최소 형태 예시:
```json
{
  "id": "hospital-001",
  "name": "스마트요양병원",
  "floors": [
    {
      "id": "1F",
      "name": "1F",
      "floorMap": { "type": "image", "src": null },
      "rooms": [
        {
          "id": "101",
          "roomNo": "101",
          "type": "treatment",
          "polygon": [[0.5, 0.06], [0.68, 0.06], [0.68, 0.22], [0.5, 0.22]],
          "beds": [],
          "zones": [{ "id": "101__area", "kind": "area" }]
        }
      ]
    }
  ]
}
```

---

## 3. `PUT /hospital` — 병원 구조 저장

| 항목 | 내용 |
|---|---|
| 용도 | 관리자 앱(Floor Editor 등에서 상태가 바뀔 때마다 800ms 디바운스 후) 병원 구조 전체를 통째로 저장한다. 이미 저장된 게 있으면 덮어쓰고(upsert), 없으면 새로 만든다. |
| Content-Type | `application/json` |
| 구현 위치 | `backend/app/routers/hospital.py`의 `put_hospital` |
| Request Body | 제한 없는 JSON 객체(`dict`) — 스키마 검증을 하지 않는다. 프론트/관리자 쪽 `hospital` 객체를 그대로 받는다. |

**응답 (200 OK)** — 저장한 값을 그대로 반환한다(요청 본문과 동일).

> ⚠ 이 엔드포인트는 Pydantic 스키마 검증이 없어(자유 형식 JSON을 그대로
> 받으므로) 형식이 잘못된 값도 저장될 수 있다. 반영 시점의 검증은 이 값을
> "읽어서 화면에 반영하는" 프론트엔드 쪽(`useDashboardStore.js`의
> `isValidHospitalStructure`)에서 담당한다 — 백엔드는 그대로 저장만 한다.

---

## 4. `POST /events/ingest` — 센서 이벤트 수신

| 항목 | 내용 |
|---|---|
| 용도 | 센서(더미 또는 실제)가 감지한 이벤트 1건을 기록한다. |
| Content-Type | `application/json` |
| 구현 위치 | `backend/app/routers/events.py`의 `ingest_event`, 검증 스키마 `backend/app/schemas.py`의 `SensorEventIn` |

**Request Body 명세**

| 필드명 | 타입 | 필수 | 값 범위 / 설명 |
|---|---|---|---|
| `floor_id` | string | Y | 층 id — 대시보드가 실제로 갖고 있는 `hospital.floors[].id`와 일치해야 알람이 반영된다. |
| `room_id` | string | Y | 방 id — `hospital.floors[].rooms[].id`와 일치해야 한다. |
| `zone_id` | string | Y | 구역 id — `rooms[].zones[].id`와 일치해야 한다. |
| `alarm_type` | string | Y | 알람 종류 — `"fall"` \| `"breath"` \| `"inactivity"` \| `"sensor"` (문자열 값 자체를 강제 검증하지는 않는다 — 임의 문자열도 저장은 되지만, 프론트가 인식하는 값은 이 4가지뿐이다). |

**Request 샘플**
```json
{
  "floor_id": "1F",
  "room_id": "101",
  "zone_id": "101__area",
  "alarm_type": "fall"
}
```

**응답**

| 상태 코드 | 의미 | 발생 조건 |
|---|---|---|
| `200 OK` | 정상 저장 | 필수 필드 검증 통과, DB 저장 성공 |
| `422 Unprocessable Entity` | 검증 실패 | 필수 필드 누락/타입 불일치 (FastAPI/Pydantic 자동 검증) |

**200 OK 응답 샘플** (`SensorEventOut`, 실제 호출 결과)
```json
{
  "id": 1016,
  "floor_id": "1F",
  "room_id": "101",
  "zone_id": "101__area",
  "alarm_type": "fall",
  "created_at": "2026-07-30T08:23:51"
}
```

**422 응답 샘플** (실제 호출 결과 — 예: `room_id`/`zone_id`/`alarm_type` 누락)
```json
{
  "detail": [
    { "type": "missing", "loc": ["body", "room_id"], "msg": "Field required", "input": { "floor_id": "1F" } },
    { "type": "missing", "loc": ["body", "zone_id"], "msg": "Field required", "input": { "floor_id": "1F" } },
    { "type": "missing", "loc": ["body", "alarm_type"], "msg": "Field required", "input": { "floor_id": "1F" } }
  ]
}
```

---

## 5. `GET /events` — 센서 이벤트 조회

| 항목 | 내용 |
|---|---|
| 용도 | 마지막으로 받은 이벤트 이후에 새로 생긴 이벤트만 오름차순으로 가져온다. 메인 대시보드가 1초 간격으로 폴링한다(`hooks/useSensorEventPolling.js`). |
| 구현 위치 | `backend/app/routers/events.py`의 `list_events` |

**Query Parameter**

| 이름 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `since_id` | integer | `0` | 이 값보다 `id`가 큰 이벤트만 반환(오름차순 정렬). 프론트는 매번 받은 것 중 가장 큰 `id`를 기억해 다음 요청의 `since_id`로 사용한다. |
| `limit` | integer | `50` | 한 번에 최대 몇 건까지 반환할지. |

**응답 (200 OK) 샘플** (`SensorEventOut[]`, 실제 호출 결과)
```json
[
  { "id": 1, "floor_id": "2F", "room_id": "2F-room-toilet", "zone_id": "2F-zone-toilet", "alarm_type": "sensor", "created_at": "2026-07-30T06:39:28" },
  { "id": 2, "floor_id": "2F", "room_id": "2F-room-toilet", "zone_id": "2F-zone-toilet", "alarm_type": "inactivity", "created_at": "2026-07-30T06:39:33" }
]
```
(위 샘플의 `room_id`/`zone_id`는 과거 더미 센서 기본값 수정 전에 쌓인 이력이라
지금 프론트 시드 데이터와 형식이 다르다 — 참고용 원본 응답 그대로를 실었다.)

---

## 6. CORS

`backend/app/config.py`의 `CORS_ORIGINS`에 등록된 origin에서만 브라우저
호출이 허용된다. 기본값은 `frontend`(5173)/`admin`(5174) 개발 서버 주소이며,
다른 주소에서 호출하려면 환경변수 `CORS_ORIGINS`(콤마로 구분)로 추가해야 한다.
