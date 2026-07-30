from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import StallStatus
from ..schemas import StallIngestIn
from ..serializers import serialize_stall

router = APIRouter(tags=["ingest"])


# 실제 mmWave 센서든 더미 센서 스크립트든, 이 엔드포인트 하나로 수신한다(질의응답.txt 스펙 그대로).
# stall_id 기준으로 최신 상태만 upsert한다 — 이력이 아니라 "현재 상태 조회"가 목적이기 때문.
@router.post("/ingest/status")
def ingest_status(payload: StallIngestIn, db: Session = Depends(get_db)):
    row = db.get(StallStatus, payload.stall_id)
    if row is None:
        row = StallStatus(id=payload.stall_id, name=f"화장실 {payload.stall_id}칸")
        db.add(row)

    row.target_present = payload.targetPresent
    row.fall_detected = payload.fallDetected
    row.breath_status = payload.breathStatus

    db.commit()
    db.refresh(row)
    return serialize_stall(row)
