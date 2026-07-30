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
import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import SensorEvent
from ..schemas import SensorEventIn, SensorEventOut

router = APIRouter(prefix="/events", tags=["events"])
logger = logging.getLogger(__name__)


@router.post("/ingest", response_model=SensorEventOut)
def ingest_event(payload: SensorEventIn, db: Session = Depends(get_db)):
    event = SensorEvent(**payload.model_dump())
    db.add(event)
    try:
        db.commit()
    except Exception:
        # 이전에는 이 commit이 실패하면(예: SQLite 잠금) 로그 한 줄 없이 500만 나가서,
        # 낙상/호흡이상 이벤트가 저장 안 됐다는 사실 자체를 아무도 알 수 없었다.
        db.rollback()
        logger.exception(
            "센서 이벤트 저장 실패 floor=%s room=%s zone=%s type=%s",
            payload.floor_id, payload.room_id, payload.zone_id, payload.alarm_type,
        )
        raise HTTPException(status_code=503, detail="이벤트 저장 실패 — 재전송이 필요합니다")
    db.refresh(event)
    logger.info(
        "event ingested id=%s floor=%s room=%s zone=%s type=%s",
        event.id, event.floor_id, event.room_id, event.zone_id, event.alarm_type,
    )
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


@router.get("/max-id")
def get_max_event_id(db: Session = Depends(get_db)):
    # 프론트(useSensorEventPolling.js)가 마운트 시 이 값과 로컬에 캐시해둔 since_id
    # 커서를 비교해, 백엔드 DB가 재구성되어 커서보다 실제 최대 id가 작아진 경우를
    # 감지하고 커서를 리셋하는 데 쓴다 — 그렇지 않으면 그 워크스테이션은 새 이벤트를
    # 영원히 못 받는다(과거 실제로 겪은 유형의 버그).
    max_id = db.scalar(select(func.max(SensorEvent.id))) or 0
    return {"max_id": max_id}
