import os

DATABASE_URL = os.environ.get(
    "DATABASE_URL",
    "postgresql+psycopg://hospital:hospital@localhost:5432/hospital_dashboard",
)

# Vite 개발 서버 기본 포트(5173)와 예비 포트(5174)를 기본 허용한다.
CORS_ORIGINS = os.environ.get(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174",
).split(",")
