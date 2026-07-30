# (작성자: 배창현) 260730 최초 작성
# 기능: FastAPI 앱의 진입점 — CORS 설정, 라우터(hospital/events) 등록, 헬스체크
#       엔드포인트, 서버 기동 시 DB 테이블 자동 생성(on_startup)을 담당한다.
# 출력: 화면 출력 없음 — 실행하면 http://localhost:8000 에서 REST API를 제공한다
#       (`uvicorn app.main:app`으로 구동).
# 사용 라이브러리: fastapi(FastAPI 앱 객체·라우팅), fastapi.middleware.cors(CORS
#       허용 — frontend 5173/admin 5174 개발 서버의 교차 출처 요청을 허용),
#       database.py의 Base/engine(SQLAlchemy 테이블 생성).
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import CORS_ORIGINS
from .database import Base, engine
from .routers import events, hospital

app = FastAPI(title="Smart Hospital Dashboard API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(hospital.router)
app.include_router(events.router)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)
