# (작성자: 지기석) 260730 신규 작성
# 기능: 관리자 앱(admin/)의 평면도/로고 이미지 업로드를 실제로 받아 디스크에 저장하고,
#       정적 파일로 다시 서빙할 수 있는 URL을 돌려주는 API.
#       (이전에는 admin/src/components/hospital/FloorManager.jsx·LogoUploader.jsx가
#       URL.createObjectURL(file)로 만든 blob: URL을 그대로 hospital 구조에 저장했다 —
#       blob: URL은 만든 탭(세션)에만 유효해서, admin 탭을 새로고침하면 자기 화면도
#       깨지고 다른 origin인 대시보드(frontend/)에서는 애초에 열리지도 않았다. 이제
#       실제 파일을 백엔드에 저장하고 그 URL(/uploads/<파일명>)을 구조에 저장하므로,
#       어느 origin에서 열어도 동일하게 보인다.)
# 출력: POST /uploads/image — 저장된 파일의 상대 경로(url)를 반환. 실제 파일 서빙은
#       main.py가 StaticFiles로 /uploads 경로에 마운트해서 처리한다.
# 사용 라이브러리: fastapi(APIRouter, UploadFile, File, HTTPException), pathlib(파일
#       저장 경로), uuid(원본 파일명 충돌 방지 겸 임의 추측 방지).
import uuid
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile

# prefix가 "/upload"(단수)인 이유: 실제 업로드된 파일은 main.py가 StaticFiles로
# "/uploads"(복수) 경로에 마운트해서 서빙한다 — 같은 접두사를 쓰면 Starlette가 이
# POST 라우트보다 StaticFiles Mount를 먼저 매치해 405를 돌려주는 문제가 생길 수 있어
# 두 경로를 분리했다.
router = APIRouter(prefix="/upload", tags=["uploads"])

UPLOAD_DIR = Path(__file__).resolve().parent.parent.parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_CONTENT_TYPES = {"image/png", "image/jpeg", "image/webp", "image/gif"}
MAX_UPLOAD_BYTES = 8 * 1024 * 1024  # 8MB — 인증 없는 엔드포인트라 최소한의 크기 제한을 둔다.


@router.post("/image")
async def upload_image(file: UploadFile = File(...)):
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(status_code=415, detail=f"지원하지 않는 이미지 형식입니다: {file.content_type}")

    body = await file.read()
    if len(body) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="이미지 용량이 너무 큽니다(최대 8MB)")

    ext = Path(file.filename or "").suffix.lower() or ".png"
    filename = f"{uuid.uuid4().hex}{ext}"
    (UPLOAD_DIR / filename).write_bytes(body)

    return {"url": f"/uploads/{filename}"}
