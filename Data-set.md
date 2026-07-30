1. 데이터 전송 프로토콜
HTTP 기반의 REST API를 사용합니다.
Application Protocol : REST API
Transport : HTTP/TCP
데이터 형식 : JSON
API 서버 : FastAPI
저장소 : PostgreSQL
프론트엔드 : React
실시간 방식 : 주기적 Polling

2. JSON 데이터 샘플

2-1 센서 상태 전송
API
POST /ingest/status 화장실 현재 상태 확인
Content-Type: application/json
{
  "stall_id": 3,
  "targetPresent": true,
  "fallDetected": false,
  "breathStatus": "normal"
}
stall_id(integer) : 화장실 칸 식별자, 현재 1~8
targetPresent(boolean) : 사람 존재 여부
fallDetected(boolean) : 낙상 감지 여부
breathStatus(string) : 호흡 감지 여부 (normal, abnormal, na)

정상 재실 상태 예제
{
  "stall_id": 3,
  "targetPresent": true,
  "fallDetected": false,
  "breathStatus": "normal"
}

빈칸 상태 예제
{
  "stall_id": 3,
  "targetPresent": false,
  "fallDetected": false,
  "breathStatus": "na"
}

낙상 상태 예제
{
  "stall_id": 3,
  "targetPresent": true,
  "fallDetected": true,
  "breathStatus": "normal"
}

호흡 이상 상태 예제
{
  "stall_id": 3,
  "targetPresent": true,
  "fallDetected": false,
  "breathStatus": "abnormal"
}

2-2 React 최신 상태 조회
API
GET /stalls/status
[
  {
    "id": 1,
    "name": "화장실 1칸",
    "targetPresent": false,
    "fallDetected": false,
    "breathStatus": "na",
    "updatedAt": "2026-07-20 10:20:31"
  },
  {
    "id": 2,
    "name": "화장실 2칸",
    "targetPresent": true,
    "fallDetected": false,
    "breathStatus": "normal",
    "updatedAt": "2026-07-20 10:20:32"
  },
  {
    "id": 3,
    "name": "화장실 3칸",
    "targetPresent": true,
    "fallDetected": true,
    "breathStatus": "normal",
    "updatedAt": "2026-07-20 10:20:32"
  }
]

3. 상태값 및 식별자 매핑 규칙
화장실 재실 상태 / 낙상 발생 상태 / 호흡 이상 상태 이렇게 나누고 각각
  "targetPresent": true / false
  "fallDetected": true / false
  "breathStatus": normal / abnormal / na
이렇게 나눕니다.

4. 데이터 전송 주기
센서 프로그램 -> FastAPI (POST /ingest/status - 1초)
React -> FastAPI (GET /stalls/status - 1초)
