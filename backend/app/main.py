# (작성자: 배창현) 260730 최초 작성
# 기능: FastAPI 앱의 진입점 — CORS 설정, 라우터(hospital/events) 등록, 헬스체크
#       엔드포인트, 서버 기동 시 DB 테이블 자동 생성(on_startup)을 담당한다.
# 출력: 화면 출력 없음 — 실행하면 http://localhost:8000 에서 REST API를 제공한다
#       (`uvicorn app.main:app`으로 구동).
# 사용 라이브러리: fastapi(FastAPI 앱 객체·라우팅), fastapi.middleware.cors(CORS
#       허용 — frontend 5173/admin 5174 개발 서버의 교차 출처 요청을 허용),
#       database.py의 Base/engine(SQLAlchemy 테이블 생성).
import logging

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from .config import CORS_ORIGINS
from .database import Base, SessionLocal, engine
from .routers import events, hospital, uploads
from .routers.uploads import UPLOAD_DIR

# 여태 이 프로젝트 어디에도 로깅 설정이 없어(각 라우터의 logger.info/exception 호출이
# 실제로는 출력되지 않고 버려짐), 이벤트 저장 실패 등이 나도 서버 콘솔에 아무 흔적이
# 안 남았다. 콘솔 출력이라도 남도록 앱 시작 시 기본 로깅을 설정한다.
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

app = FastAPI(title="Smart Hospital Dashboard API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(hospital.router)
app.include_router(events.router)
app.include_router(uploads.router)

# 업로드된 평면도/로고 이미지를 실제로 내려주는 정적 경로 — routers/uploads.py의
# POST /upload/image가 저장한 파일을 여기서 서빙한다. StaticFiles는 GET/HEAD만
# 처리하므로 POST /upload/image(다른 접두사)와 경로가 겹치지 않는다.
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


@app.get("/health")
def health():
    # 이전에는 DB를 전혀 건드리지 않는 고정값이라, DB 파일이 잠기거나 손상돼도
    # 계속 "ok"를 반환했다 — 실제로 DB에 질의해봐서 그 상태까지 반영한다.
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
        return {"status": "ok"}
    except Exception:
        logging.getLogger(__name__).exception("health check DB probe failed")
        raise HTTPException(status_code=503, detail={"status": "db_error"})


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)
