# (작성자: 배창현) 260730 최초 작성
# 기능: 병원/층/호실 "구조" 저장·조회 API. 관리자 앱(admin/, 5174)이 PUT으로
#       구조 전체(층/방/평면도/벽/문/구역/침대 배치)를 저장하고, 메인 대시보드
#       (frontend/, 5173)가 GET을 폴링해 가져간다. 구조는 자유 형식 JSON 한
#       덩어리로 통째 저장하며, 행은 항상 1개(id 고정값 "hospital-001")만
#       유지되는 단일 레코드 upsert 방식이다 — 아직 한 번도 저장된 적이 없으면
#       GET은 204(No Content)를 반환한다.
# 출력: 없음 — FastAPI 라우터 정의. app/main.py가 include_router로 등록해야
#       실제로 /hospital 경로가 열린다.
# 사용 라이브러리: fastapi(APIRouter, Body, Depends, Response), sqlalchemy.orm.Session
#       (database.py의 get_db 의존성으로 세션을 받는다).
from typing import Any

from fastapi import APIRouter, Body, Depends, Response
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import HospitalStructure

router = APIRouter(tags=["hospital"])

HOSPITAL_ID = "hospital-001"


@router.get("/hospital")
def get_hospital(response: Response, db: Session = Depends(get_db)):
    row = db.get(HospitalStructure, HOSPITAL_ID)
    if row is None:
        response.status_code = 204
        return None
    return row.data


@router.put("/hospital")
def put_hospital(payload: dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    row = db.get(HospitalStructure, HOSPITAL_ID)
    if row is None:
        row = HospitalStructure(id=HOSPITAL_ID, data=payload)
        db.add(row)
    else:
        row.data = payload
    db.commit()
    db.refresh(row)
    return row.data
