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
