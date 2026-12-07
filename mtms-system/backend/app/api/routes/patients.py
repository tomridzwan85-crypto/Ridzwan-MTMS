import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from ...models.patient import PatientCreate
from ...repositories import patient_repo
from ..deps import get_db, require_role

router = APIRouter()


@router.get("")
def list_patients(db: sqlite3.Connection = Depends(get_db)) -> list[dict]:
    return patient_repo.list_patients(db)


@router.post("")
def create_patient(
    payload: PatientCreate,
    db: sqlite3.Connection = Depends(get_db),
    _: dict = Depends(require_role(("Admin", "Pegawai Perubatan", "PPP / Jururawat"))),
) -> dict:
    now = datetime.now(timezone.utc).isoformat()
    pid = f"pat_{uuid.uuid4().hex[:10]}"
    year = datetime.now(timezone.utc).year
    existing = patient_repo.list_patients(db)
    seq = len(existing) + 1
    methadone_id = payload.methadone_id or f"MTM-{year}-{seq:04d}"

    expiry = payload.active_prescription.expiry_date
    if not expiry:
        prescribed_dt = datetime.fromisoformat(payload.active_prescription.prescribed_date)
        expiry = (prescribed_dt + timedelta(days=90)).date().isoformat()

    patient_data = {
        "id": pid,
        "methadone_id": methadone_id,
        "full_name": payload.full_name,
        "ic_number": payload.ic_number,
        "dob": payload.dob,
        "gender": payload.gender,
        "phone": payload.phone,
        "address": payload.address,
        "emergency_contact_name": payload.emergency_contact_name,
        "emergency_contact_phone": payload.emergency_contact_phone,
        "start_date": payload.start_date,
        "phase": payload.phase,
        "status": payload.status,
        "default_regimen": payload.default_regimen,
        "split_morning_mg": payload.split_morning_mg,
        "dsm5_confirmed": payload.dsm5_confirmed,
        "consent_signed": payload.consent_signed,
        "parent_guardian_consent": payload.parent_guardian_consent,
        "created_at": now,
        "updated_at": now,
    }
    rx_data = {
        "id": f"rx_{pid}",
        "dose_mg": payload.active_prescription.dose_mg,
        "prescribed_date": payload.active_prescription.prescribed_date,
        "expiry_date": expiry,
        "prescribed_by": payload.active_prescription.prescribed_by,
        "notes": payload.active_prescription.notes,
    }
    patient_repo.upsert_patient(db, patient_data, rx_data)
    return patient_repo.get_patient(db, pid) or {}


@router.delete("/{patient_id}")
def remove_patient(
    patient_id: str,
    db: sqlite3.Connection = Depends(get_db),
    _: dict = Depends(require_role(("Admin", "Pegawai Perubatan"))),
) -> dict[str, str]:
    patient = patient_repo.get_patient(db, patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Pesakit tidak ditemui.")
    has_disp = db.execute(
        "SELECT 1 FROM dispensing_records WHERE patient_id = ? LIMIT 1",
        (patient_id,),
    ).fetchone()
    if has_disp:
        raise HTTPException(
            status_code=400,
            detail="Rekod pesakit dengan sejarah pendispensan tidak boleh dipadam.",
        )
    patient_repo.delete_patient(db, patient_id)
    return {"deleted": patient_id}
