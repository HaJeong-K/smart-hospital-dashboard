# (작성자: 배창현) 260730 최초 작성
# 기능: SQLAlchemy 엔진/세션/Base를 초기화하고, 요청마다 DB 세션을 열고 반드시
#       닫아주는 FastAPI 의존성(get_db)을 제공한다.
# 출력: 없음 — 다른 모듈(models.py, routers/*)이 import해서 쓰는 기반 모듈.
# 사용 라이브러리: sqlalchemy(create_engine, sessionmaker, declarative_base) — DB
#       종류(SQLite/PostgreSQL 등)는 config.py의 DATABASE_URL로만 결정되고, 이
#       파일의 코드는 DB 종류와 무관하게 그대로 동작한다.
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from .config import DATABASE_URL

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, pool_pre_ping=True, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
