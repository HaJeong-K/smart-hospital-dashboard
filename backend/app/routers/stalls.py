from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import StallStatus
from ..schemas import StallStatusOut
from ..serializers import serialize_stall

router = APIRouter(tags=["stalls"])


@router.get("/stalls/status", response_model=list[StallStatusOut])
def get_stalls_status(db: Session = Depends(get_db)):
    rows = db.execute(select(StallStatus).order_by(StallStatus.id)).scalars().all()
    return [serialize_stall(r) for r in rows]
