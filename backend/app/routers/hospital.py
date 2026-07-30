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
