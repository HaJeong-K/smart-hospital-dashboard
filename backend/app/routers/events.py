from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import SensorEvent
from ..schemas import SensorEventIn, SensorEventOut

router = APIRouter(prefix="/events", tags=["events"])


@router.post("/ingest", response_model=SensorEventOut)
def ingest_event(payload: SensorEventIn, db: Session = Depends(get_db)):
    event = SensorEvent(**payload.model_dump())
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@router.get("", response_model=list[SensorEventOut])
def list_events(since_id: int = 0, limit: int = 50, db: Session = Depends(get_db)):
    stmt = (
        select(SensorEvent)
        .where(SensorEvent.id > since_id)
        .order_by(SensorEvent.id.asc())
        .limit(limit)
    )
    return db.scalars(stmt).all()
