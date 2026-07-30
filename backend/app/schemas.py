# (작성자: 배창현) 260730 최초 작성
# 기능: 센서 이벤트 API(routers/events.py)의 요청/응답 형태를 검증·직렬화하는
#       Pydantic 모델. SensorEventIn은 POST /events/ingest 요청 바디를, SensorEventOut은
#       그 응답 및 GET /events 목록 조회 응답을 검증/변환한다.
# 출력: 없음 — routers/events.py가 import해서 쓰는 검증/직렬화 모델 정의 파일.
# 사용 라이브러리: pydantic(BaseModel — 요청 바디 검증, ORM 객체→JSON 직렬화),
#       datetime(created_at 필드 타입).
from datetime import datetime

from pydantic import BaseModel


class SensorEventIn(BaseModel):
    floor_id: str
    room_id: str
    zone_id: str
    alarm_type: str


class SensorEventOut(BaseModel):
    id: int
    floor_id: str
    room_id: str
    zone_id: str
    alarm_type: str
    created_at: datetime

    class Config:
        from_attributes = True
