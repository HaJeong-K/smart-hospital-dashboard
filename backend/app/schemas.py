from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

BreathStatus = Literal["normal", "abnormal", "na"]


# ---- 2-1 센서 상태 수신 (POST /ingest/status) ----
# 질의응답.txt 스펙 그대로: stall_id는 snake_case, 나머지는 camelCase.
class StallIngestIn(BaseModel):
    stall_id: int = Field(ge=1, le=8)
    targetPresent: bool
    fallDetected: bool
    breathStatus: BreathStatus


# ---- 2-2 React 최신 상태 조회 (GET /stalls/status) ----
# updatedAt은 "YYYY-MM-DD HH:MM:SS" 문자열로 내려줘야 해서(질의응답.txt 예시 형식),
# ORM row -> dict 변환은 serializers.serialize_stall()에서 직접 처리하고 여기서는 응답 스키마만 문서화한다.
class StallStatusOut(BaseModel):
    id: int
    name: Optional[str] = None
    targetPresent: bool
    fallDetected: bool
    breathStatus: BreathStatus
    updatedAt: str


# ---- 환자 정보 (센서 데이터와 별개의 DB 저장) ----
class PatientBase(BaseModel):
    name: str = ""
    age: int = 0
    history: str = ""
    currentSymptom: str = Field(default="", serialization_alias="currentSymptom")
    fallCount: int = Field(default=0, serialization_alias="fallCount")
    breathCount: int = Field(default=0, serialization_alias="breathCount")
    floorId: Optional[str] = Field(default=None, serialization_alias="floorId")
    floorName: Optional[str] = Field(default=None, serialization_alias="floorName")
    roomId: Optional[str] = Field(default=None, serialization_alias="roomId")
    roomNo: Optional[str] = Field(default=None, serialization_alias="roomNo")
    bedId: Optional[str] = Field(default=None, serialization_alias="bedId")
    bedLabel: Optional[str] = Field(default=None, serialization_alias="bedLabel")

    model_config = ConfigDict(populate_by_name=True)


class PatientCreate(PatientBase):
    pass


class PatientUpdate(BaseModel):
    name: Optional[str] = None
    age: Optional[int] = None
    history: Optional[str] = None
    currentSymptom: Optional[str] = None
    fallCount: Optional[int] = None
    breathCount: Optional[int] = None
    floorId: Optional[str] = None
    floorName: Optional[str] = None
    roomId: Optional[str] = None
    roomNo: Optional[str] = None
    bedId: Optional[str] = None
    bedLabel: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True)


class PatientOut(PatientBase):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: int
    currentSymptom: str = Field(validation_alias="current_symptom", serialization_alias="currentSymptom")
    fallCount: int = Field(validation_alias="fall_count", serialization_alias="fallCount")
    breathCount: int = Field(validation_alias="breath_count", serialization_alias="breathCount")
    floorId: Optional[str] = Field(default=None, validation_alias="floor_id", serialization_alias="floorId")
    floorName: Optional[str] = Field(default=None, validation_alias="floor_name", serialization_alias="floorName")
    roomId: Optional[str] = Field(default=None, validation_alias="room_id", serialization_alias="roomId")
    roomNo: Optional[str] = Field(default=None, validation_alias="room_no", serialization_alias="roomNo")
    bedId: Optional[str] = Field(default=None, validation_alias="bed_id", serialization_alias="bedId")
    bedLabel: Optional[str] = Field(default=None, validation_alias="bed_label", serialization_alias="bedLabel")
    createdAt: datetime = Field(validation_alias="created_at", serialization_alias="createdAt")
    updatedAt: datetime = Field(validation_alias="updated_at", serialization_alias="updatedAt")
