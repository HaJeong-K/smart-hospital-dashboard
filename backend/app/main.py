from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import CORS_ORIGINS
from .database import Base, SessionLocal, engine
from .models import Patient, StallStatus
from .routers import ingest, patients, stalls
from .routers.patients import FIELD_MAP
from .seed_data import SEED_PATIENTS

app = FastAPI(title="Smart Hospital Dashboard API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ingest.router)
app.include_router(stalls.router)
app.include_router(patients.router)


@app.get("/health")
def health():
    return {"status": "ok"}


def _seed(db):
    # 화장실 칸 1~8 초기 행(빈칸/na)을 미리 만들어 둔다 — 더미/실제 센서가 아직 POST하지
    # 않은 칸도 GET /stalls/status 목록에 바로 나타나게 하기 위함.
    if db.query(StallStatus).count() == 0:
        for stall_id in range(1, 9):
            db.add(StallStatus(
                id=stall_id,
                name=f"화장실 {stall_id}칸",
                target_present=False,
                fall_detected=False,
                breath_status="na",
            ))

    # 환자 DB가 비어 있을 때만 프론트엔드 데모 데이터와 동일한 샘플을 심어 둔다.
    if db.query(Patient).count() == 0:
        for row in SEED_PATIENTS:
            db.add(Patient(**{FIELD_MAP[k]: v for k, v in row.items()}))

    db.commit()


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        _seed(db)
    finally:
        db.close()
