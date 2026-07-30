# (작성자: 배창현) 260730 최초 작성
# 기능: 환경변수로 덮어쓸 수 있는 백엔드 설정값(DB 접속 주소, CORS 허용 origin)을
#       한 곳에 모아둔다 — 배포 환경마다 달라지는 값을 코드 수정 없이 환경변수로
#       바꿀 수 있도록 하기 위함이다.
# 출력: 없음 — 다른 모듈(database.py, main.py)이 import해서 쓰는 상수 정의 파일.
# 사용 라이브러리: os(환경변수 조회).
import os

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./hospital.db")

# frontend(5173)/admin(5174) 개발 서버 기본 포트를 허용한다.
CORS_ORIGINS = os.environ.get(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,"
    "http://localhost:5174,http://127.0.0.1:5174",
).split(",")
