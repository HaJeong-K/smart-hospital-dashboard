# (작성자: 배창현) 260730 최초 작성
# 기능: 센서(더미 또는 실제) 이벤트 수신·조회 API. POST /events/ingest로 한
#       건씩 쌓고, GET /events?since_id=로 그 이후에 생긴 이벤트만 오름차순으로
#       조회한다 — 프론트가 매번 전체 이력을 다시 받지 않고 마지막으로 본 id
#       이후의 새 이벤트만 폴링하도록 하기 위함이다(frontend/src/hooks/
#       useSensorEventPolling.js가 이 방식으로 호출한다).
# 출력: 없음 — FastAPI 라우터 정의. app/main.py가 include_router로 등록해야
#       실제로 /events 경로가 열린다.
# 사용 라이브러리: fastapi(APIRouter, Depends), sqlalchemy(select — since_id 이후
#       레코드만 필터링), sqlalchemy.orm.Session.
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
