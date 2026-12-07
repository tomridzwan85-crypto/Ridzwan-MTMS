import sqlite3
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from ...models.reports import IncidentReportRequest
from ...repositories import dispensing_repo, patient_repo, reports_repo, screening_repo
from ...services.report_compiler_service import (
    compile_monthly_summary,
    compile_patient_monthly_report,
)
from ..deps import get_db, require_role

router = APIRouter()


@router.get("/monthly-summary")
def monthly_summary(month: str, db: sqlite3.Connection = Depends(get_db)) -> dict:
    return compile_monthly_summary(
        patient_repo.list_patients(db),
        dispensing_repo.list_dispensing_records(db),
        month,
    )


@router.get("/patient-monthly/{patient_id}")
def patient_monthly_report(
    patient_id: str,
    month: str,
    db: sqlite3.Connection = Depends(get_db),
) -> dict:
    patients = patient_repo.list_patients(db)
    patient = next((p for p in patients if p["id"] == patient_id), None)
    if not patient:
        raise HTTPException(status_code=404, detail="Pesakit tidak ditemui.")
    assessments = [
        dict(r)
        for r in db.execute(
            "SELECT * FROM clinical_assessments WHERE patient_id = ? ORDER BY visit_date ASC",
            (patient_id,),
        ).fetchall()
    ]
    ekgs = [
        dict(r)
        for r in db.execute(
            "SELECT * FROM ekg_records WHERE patient_id = ? ORDER BY test_date ASC",
            (patient_id,),
        ).fetchall()
    ]
    docs = [
        dict(r)
        for r in db.execute(
            "SELECT * FROM official_document_logs WHERE patient_id = ? ORDER BY issued_at ASC",
            (patient_id,),
        ).fetchall()
    ]
    return compile_patient_monthly_report(
        patient=patient,
        dispensing_records=dispensing_repo.list_dispensing_records(db),
        clinical_assessments=assessments,
        urine_tests=screening_repo.list_urine_tests(db, patient_id),
        lab_screenings=screening_repo.list_lab_screenings(db, patient_id),
        ekg_records=ekgs,
        incident_reports=reports_repo.list_incident_reports(db),
        official_document_logs=docs,
        month_prefix=month,
    )


@router.get("/incidents")
def list_incidents(db: sqlite3.Connection = Depends(get_db)) -> list[dict]:
    return reports_repo.list_incident_reports(db)


@router.post("/incidents")
def create_incident(
    payload: IncidentReportRequest,
    db: sqlite3.Connection = Depends(get_db),
    user: dict = Depends(require_role(("Admin", "Pegawai Perubatan", "Pegawai Farmasi", "PPP / Jururawat"))),
) -> dict:
    now = datetime.now(timezone.utc).isoformat()
    rep = {
        "id": f"inc_{uuid.uuid4().hex[:10]}",
        **payload.model_dump(),
        "reported_by": user["full_name"],
        "created_at": now,
        "updated_at": now,
    }
    reports_repo.insert_incident_report(db, rep)
    return rep
