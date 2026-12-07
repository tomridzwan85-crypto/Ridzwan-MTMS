import sqlite3
import uuid
from datetime import date, datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from ...models.dispensing import DispenseRegimenRequest
from ...repositories import dispensing_repo, ledger_repo, patient_repo
from ..deps import get_db, require_role

router = APIRouter()


@router.get("")
def get_dispensing_history(
    patient_id: str | None = None,
    db: sqlite3.Connection = Depends(get_db),
) -> list[dict]:
    return dispensing_repo.list_dispensing_records(db, patient_id)


@router.post("")
def create_dispensing(
    payload: DispenseRegimenRequest,
    db: sqlite3.Connection = Depends(get_db),
    user: dict = Depends(require_role(("Admin", "Pegawai Perubatan", "Pegawai Farmasi", "PPP / Jururawat"))),
) -> dict:
    patient = patient_repo.get_patient(db, payload.patient_id)
    if not patient or patient["status"] != "Aktif":
        raise HTTPException(status_code=400, detail="Pesakit tidak ditemui atau tidak aktif.")

    today = date.today().isoformat()
    now_iso = datetime.now(timezone.utc).isoformat()
    volume_ml = round(payload.dose_mg / 5.0, 2)
    current_bal = ledger_repo.get_latest_balance_ml(db)
    if current_bal < volume_ml:
        raise HTTPException(status_code=400, detail="Baki lejar psikotropik tidak mencukupi.")

    rec_id = f"dsp_{uuid.uuid4().hex[:10]}"
    dispensing_type = "DBB" if payload.regimen_category == "Request Due to TCA other agency" and not payload.include_dot_today else "DOT"
    bottles = payload.dbb_bottles or payload.tca_bottles_count or (2 if payload.regimen_category == "Split Dose" else 1)
    end_dt = (date.today() + timedelta(days=max(0, bottles - 1))).isoformat()

    rec = {
        "id": rec_id,
        "patient_id": patient["id"],
        "dispensing_type": dispensing_type,
        "regimen_category": payload.regimen_category,
        "dose_mg": payload.dose_mg,
        "volume_ml": volume_ml,
        "dilution_ml": payload.dilution_ml,
        "bottle_count": bottles,
        "days_supply": 1,
        "coverage_start_date": today,
        "coverage_end_date": end_dt,
        "dispensed_date": today,
        "dispensed_at": now_iso,
        "dispensed_by": user["full_name"],
        "notes": payload.notes,
        "split_morning_dose_mg": payload.split_morning_dose_mg,
        "split_evening_dose_mg": payload.split_evening_dose_mg,
        "tca_agency_name": payload.tca_agency_name,
        "tca_appointment_date": payload.tca_appointment_date,
        "tca_reference_no": payload.tca_reference_no,
    }
    dispensing_repo.insert_dispensing_record(db, rec)
    return rec
