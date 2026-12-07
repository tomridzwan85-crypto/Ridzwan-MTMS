import json
import sqlite3
from pathlib import Path
from ..repositories import audit_repo, ledger_repo, patient_repo, settings_repo


def export_sqlite_snapshot(conn: sqlite3.Connection) -> dict:
    return {
        "version": 1,
        "facilitySettings": settings_repo.get_facility_settings(conn),
        "patients": patient_repo.list_patients(conn),
        "psychotropicLedger": ledger_repo.list_ledger_entries(conn),
        "auditLogs": audit_repo.list_audit_logs(conn, limit=500),
    }


def write_backup_file(conn: sqlite3.Connection, target_path: Path) -> Path:
    target_path.parent.mkdir(parents=True, exist_ok=True)
    snapshot = export_sqlite_snapshot(conn)
    target_path.write_text(json.dumps(snapshot, indent=2), encoding="utf-8")
    return target_path
