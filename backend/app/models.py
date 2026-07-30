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
