import json
import sqlite3


def get_dbb_assessment(conn: sqlite3.Connection, patient_id: str) -> dict | None:
    row = conn.execute(
        "SELECT * FROM dbb_assessments WHERE patient_id = ?",
        (patient_id,),
    ).fetchone()
    if not row:
        return None
    data = dict(row)
    data["checklist"] = json.loads(data.pop("checklist_json", "{}"))
    return data


def upsert_dbb_assessment(conn: sqlite3.Connection, patient_id: str, dbb: dict) -> None:
    with conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO dbb_assessments
            (patient_id, eligible, max_days_allowed, category, team_extension_note,
             supporting_doc_ref, contract_signed, contract_signed_date, checklist_json,
             approved_by, approved_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                patient_id,
                1 if dbb.get("eligible") else 0,
                dbb.get("max_days_allowed", 3),
                dbb.get("category", "Standard (1-3 Hari)"),
                dbb.get("team_extension_note"),
                dbb.get("supporting_doc_ref"),
                1 if dbb.get("contract_signed") else 0,
                dbb.get("contract_signed_date"),
                json.dumps(dbb.get("checklist", {})),
                dbb.get("approved_by"),
                dbb.get("approved_at"),
            ),
        )
