import sqlite3
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from ...models.screening import LabScreeningRequest, UrineTestRequest
from ...repositories import screening_repo
from ...services.lft_evaluation_service import evaluate_lft_status
from ..deps import get_db, require_role

router = APIRouter()


@router.get("/urine")
def get_urine(patient_id: str | None = None, db: sqlite3.Connection = Depends(get_db)) -> list[dict]:
    return screening_repo.list_urine_tests(db, patient_id)


@router.post("/urine")
def add_urine(
    payload: UrineTestRequest,
    db: sqlite3.Connection = Depends(get_db),
    user: dict = Depends(require_role(("Admin", "Pegawai Perubatan", "PPP / Jururawat"))),
) -> dict:
    positives = [k for k, v in payload.strips.items() if v == "Positif"]
    summary = f"Positif: {', '.join(positives)}" if positives else "5/5 Negatif"
    item = {
        "id": f"urn_{uuid.uuid4().hex[:10]}",
        "patient_id": payload.patient_id,
        "test_date": payload.test_date,
        "schedule_type": payload.schedule_type,
        "strips": payload.strips,
        "summary": summary,
        "staff_name": user["full_name"],
        "notes": payload.notes,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    screening_repo.insert_urine_test(db, item)
    return item


@router.post("/labs")
def add_lab(
    payload: LabScreeningRequest,
    db: sqlite3.Connection = Depends(get_db),
    user: dict = Depends(require_role(("Admin", "Pegawai Perubatan", "PPP / Jururawat"))),
) -> dict:
    auto_status = evaluate_lft_status(payload.lft, payload.is_yearly_screening)
    final_status = payload.lft_status_override if payload.lft_manual_override and payload.lft_status_override else auto_status
    item = {
        "id": f"lab_{uuid.uuid4().hex[:10]}",
        "patient_id": payload.patient_id,
        "test_date": payload.test_date,
        "lft": payload.lft,
        "lft_status": final_status,
        "lft_auto_status": auto_status,
        "lft_manual_override": payload.lft_manual_override,
        "lft_override_reason": payload.lft_override_reason,
        "lft_override_by": user["full_name"] if payload.lft_manual_override else None,
        "is_yearly_screening": payload.is_yearly_screening,
        "hiv_status": payload.hiv_status,
        "hep_b_status": payload.hep_b_status,
        "hep_c_status": payload.hep_c_status,
        "tb_xray_status": payload.tb_xray_status,
        "tb_symptoms": payload.tb_symptoms,
        "infectious_monitoring_note": payload.infectious_monitoring_note,
        "recorded_by": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    screening_repo.insert_lab_screening(db, item)
    return item
