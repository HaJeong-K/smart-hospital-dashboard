import os

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./hospital.db")

# frontend(5173)/admin(5174) 개발 서버 기본 포트를 허용한다.
CORS_ORIGINS = os.environ.get(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,"
    "http://localhost:5174,http://127.0.0.1:5174",
).split(",")
