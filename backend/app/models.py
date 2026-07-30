from sqlalchemy import Boolean, Column, DateTime, Integer, String, Text, func

from .database import Base


class StallStatus(Base):
    """화장실 칸(stall)별 최신 mmWave 센서 상태. stall_id를 PK로 두고 매 POST마다 upsert한다."""

    __tablename__ = "stall_status"

    id = Column(Integer, primary_key=True)  # stall_id (1~8)
    name = Column(String, nullable=True)
    target_present = Column(Boolean, nullable=False, default=False)
    fall_detected = Column(Boolean, nullable=False, default=False)
    breath_status = Column(String, nullable=False, default="na")  # normal | abnormal | na
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Patient(Base):
    """환자 정보 - 센서 상태(stall_status)와는 별개의 독립 테이블."""

    __tablename__ = "patients"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False, default="")
    age = Column(Integer, nullable=False, default=0)
    history = Column(Text, nullable=False, default="")  # 과거 병력
    current_symptom = Column(Text, nullable=False, default="")  # 현재 증상
    fall_count = Column(Integer, nullable=False, default=0)  # 누적 낙상 횟수
    breath_count = Column(Integer, nullable=False, default=0)  # 누적 호흡이상 횟수

    # 프론트엔드 병실/병상 식별자와 느슨하게 연결(외래키 아님) — 어느 층/호실/침대인지 참고용
    floor_id = Column(String, nullable=True)
    floor_name = Column(String, nullable=True)
    room_id = Column(String, nullable=True)
    room_no = Column(String, nullable=True)
    bed_id = Column(String, nullable=True)
    bed_label = Column(String, nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
