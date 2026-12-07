import sqlite3
import uuid
from datetime import date, datetime, timezone
from fastapi import APIRouter, Depends
from ...models.ledger import DailyReconciliationRequest, LedgerStockInRequest
from ...repositories import ledger_repo
from ..deps import get_db, require_role

router = APIRouter()


@router.get("")
def get_ledger(db: sqlite3.Connection = Depends(get_db)) -> dict:
    return {
        "balance_ml": ledger_repo.get_latest_balance_ml(db),
        "entries": ledger_repo.list_ledger_entries(db),
    }


@router.post("/stock-in")
def stock_in(
    payload: LedgerStockInRequest,
    db: sqlite3.Connection = Depends(get_db),
    user: dict = Depends(require_role(("Admin", "Pegawai Farmasi"))),
) -> dict:
    now = datetime.now(timezone.utc)
    bal = ledger_repo.get_latest_balance_ml(db)
    new_bal = round(bal + payload.volume_ml, 2)
    entry = {
        "id": f"ldg_{uuid.uuid4().hex[:10]}",
        "entry_type": "MASUK",
        "entry_date": payload.entry_date or date.today().isoformat(),
        "entry_time": now.strftime("%H:%M"),
        "volume_ml": payload.volume_ml,
        "strength_mg": round(payload.volume_ml * 5.0, 2),
        "balance_after_ml": new_bal,
        "reference_no": payload.reference_no,
        "batch_no": payload.batch_no,
        "expiry_date": payload.expiry_date,
        "recorded_by": user["full_name"],
        "notes": payload.notes,
        "created_at": now.isoformat(),
    }
    ledger_repo.insert_ledger_entry(db, entry)
    return entry


@router.post("/reconcile")
def reconcile(
    payload: DailyReconciliationRequest,
    db: sqlite3.Connection = Depends(get_db),
    user: dict = Depends(require_role(("Admin", "Pegawai Farmasi", "PPP / Jururawat"))),
) -> dict:
    sys_bal = ledger_repo.get_latest_balance_ml(db)
    variance = round(payload.physical_balance_ml - sys_bal, 2)
    rec = {
        "id": f"rec_{uuid.uuid4().hex[:10]}",
        "reconciliation_date": payload.reconciliation_date or date.today().isoformat(),
        "system_balance_ml": sys_bal,
        "physical_balance_ml": payload.physical_balance_ml,
        "variance_ml": variance,
        "variance_reason": payload.variance_reason,
        "verified_by": user["full_name"],
        "verified_at": datetime.now(timezone.utc).isoformat(),
    }
    ledger_repo.upsert_daily_reconciliation(db, rec)
    return rec
