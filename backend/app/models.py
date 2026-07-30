# (작성자: 배창현) 260730 최초 작성
# 기능: SQLAlchemy ORM 모델(=DB 테이블) 정의 — 병원 구조 스냅샷(HospitalStructure)과
#       센서 이벤트(SensorEvent) 두 테이블을 다룬다. 필드별 자세한 의미는 각
#       클래스 docstring과 documents/백엔드_개발환경/03_DB_스키마.md 참고.
# 출력: 없음 — database.py의 Base를 상속하는 테이블 정의만 담는다(main.py의
#       Base.metadata.create_all이 이 클래스들을 보고 실제 테이블을 만든다).
# 사용 라이브러리: sqlalchemy(Column, Integer, String, DateTime, JSON, func.now).
from sqlalchemy import Column, DateTime, Integer, String
from sqlalchemy.sql import func
try:
    from sqlalchemy import JSON
except ImportError:  # pragma: no cover
    from sqlalchemy.types import JSON

from .database import Base


class HospitalStructure(Base):
    """admin/(5174)이 저장하는 병원/층/호실 구조 스냅샷 전체.

    구조 자체는 canvas 좌표(polygon/walls/doors 등)를 포함한 자유 형식 JSON이라
    프론트의 hospital 객체를 그대로 한 덩어리로 저장한다(단일 행, id 고정값).
    """
    __tablename__ = "hospital_structure"

    id = Column(String, primary_key=True, default="hospital-001")
    data = Column(JSON, nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class SensorEvent(Base):
    """더미(또는 실제) mmWave 센서가 특정 구역에서 감지한 이벤트 1건.

    화장실/병실 등 방 종류를 가리지 않는 범용 모델 — 대시보드의 triggerAlarm이
    이미 방 종류와 무관하게 동작하므로, 여기서도 구분하지 않는다.
    """
    __tablename__ = "sensor_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    floor_id = Column(String, nullable=False, index=True)
    room_id = Column(String, nullable=False)
    zone_id = Column(String, nullable=False)
    alarm_type = Column(String, nullable=False)  # fall | breath | inactivity | sensor
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
