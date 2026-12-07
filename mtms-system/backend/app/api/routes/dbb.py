import sqlite3
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from ...models.dbb import DbbAssessmentInput, DbbDispenseRequest
from ...repositories import dbb_repo, patient_repo
from ...services.dbb_service import calculate_dbb_dispensing
from ..deps import get_db, require_role

router = APIRouter()


@router.get("/{patient_id}")
def get_dbb(patient_id: str, db: sqlite3.Connection = Depends(get_db)) -> dict:
    return dbb_repo.get_dbb_assessment(db, patient_id) or {}


@router.put("/{patient_id}")
def save_dbb(
    patient_id: str,
    payload: DbbAssessmentInput,
    db: sqlite3.Connection = Depends(get_db),
    user: dict = Depends(require_role(("Admin", "Pegawai Perubatan"))),
) -> dict:
    if not patient_repo.get_patient(db, patient_id):
        raise HTTPException(status_code=404, detail="Pesakit tidak ditemui.")
    data = payload.model_dump()
    data["approved_by"] = user["full_name"] if payload.eligible else None
    data["approved_at"] = datetime.now(timezone.utc).isoformat() if payload.eligible else None
    dbb_repo.upsert_dbb_assessment(db, patient_id, data)
    return dbb_repo.get_dbb_assessment(db, patient_id) or {}


@router.post("/calculate")
def preview_dbb(payload: DbbDispenseRequest, db: sqlite3.Connection = Depends(get_db)) -> dict:
    patient = patient_repo.get_patient(db, payload.patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Pesakit tidak ditemui.")
    return calculate_dbb_dispensing(patient["dose_mg"], payload.days, payload.mode)
