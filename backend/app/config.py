# (작성자: 배창현) 260730 최초 작성
# (지기석, 260730 재검토) DATABASE_URL 기본값이 "sqlite:///./hospital.db"(상대경로)라,
# uvicorn을 실행한 위치(cwd)가 backend/가 아니면(예: systemd 유닛의 WorkingDirectory가
# 다르거나 Docker WORKDIR가 어긋난 경우) 조용히 다른 위치에 새 DB 파일을 만들어버릴
# 수 있었다 — 이 파일(config.py)의 실제 경로를 기준으로 backend/hospital.db를
# 절대경로로 고정해, 어느 위치에서 실행하든 항상 같은 DB 파일을 가리키게 했다.
# 기능: 환경변수로 덮어쓸 수 있는 백엔드 설정값(DB 접속 주소, CORS 허용 origin)을
#       한 곳에 모아둔다 — 배포 환경마다 달라지는 값을 코드 수정 없이 환경변수로
#       바꿀 수 있도록 하기 위함이다.
# 출력: 없음 — 다른 모듈(database.py, main.py)이 import해서 쓰는 상수 정의 파일.
# 사용 라이브러리: os(환경변수 조회), pathlib(cwd와 무관한 절대경로 계산).
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent  # backend/
DEFAULT_DB_PATH = BASE_DIR / "hospital.db"

DATABASE_URL = os.environ.get("DATABASE_URL", f"sqlite:///{DEFAULT_DB_PATH}")

# frontend(5173)/admin(5174) 개발 서버 기본 포트를 허용한다.
CORS_ORIGINS = os.environ.get(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,"
    "http://localhost:5174,http://127.0.0.1:5174",
).split(",")
