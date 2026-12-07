import json
import sqlite3


def list_ledger_entries(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute(
        "SELECT * FROM psychotropic_ledger ORDER BY entry_date ASC, created_at ASC"
    ).fetchall()
    return [dict(r) for r in rows]


def get_latest_balance_ml(conn: sqlite3.Connection) -> float:
    row = conn.execute(
        "SELECT balance_after_ml FROM psychotropic_ledger ORDER BY entry_date DESC, created_at DESC LIMIT 1"
    ).fetchone()
    return float(row["balance_after_ml"]) if row else 0.0


def insert_ledger_entry(conn: sqlite3.Connection, entry: dict) -> None:
    with conn:
        conn.execute(
            """
            INSERT INTO psychotropic_ledger
            (id, entry_type, entry_date, entry_time, volume_ml, strength_mg, balance_after_ml,
             reference_no, batch_no, expiry_date, patient_id, dispensing_record_id,
             recorded_by, notes, amendment_note_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                entry["id"],
                entry["entry_type"],
                entry["entry_date"],
                entry["entry_time"],
                entry["volume_ml"],
                entry["strength_mg"],
                entry["balance_after_ml"],
                entry["reference_no"],
                entry.get("batch_no"),
                entry.get("expiry_date"),
                entry.get("patient_id"),
                entry.get("dispensing_record_id"),
                entry["recorded_by"],
                entry.get("notes"),
                json.dumps(entry["amendment_note"]) if entry.get("amendment_note") else None,
                entry["created_at"],
            ),
        )


def upsert_daily_reconciliation(conn: sqlite3.Connection, rec: dict) -> None:
    with conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO daily_reconciliations
            (id, reconciliation_date, system_balance_ml, physical_balance_ml, variance_ml,
             variance_reason, verified_by, verified_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rec["id"],
                rec["reconciliation_date"],
                rec["system_balance_ml"],
                rec["physical_balance_ml"],
                rec["variance_ml"],
                rec.get("variance_reason"),
                rec["verified_by"],
                rec["verified_at"],
            ),
        )
