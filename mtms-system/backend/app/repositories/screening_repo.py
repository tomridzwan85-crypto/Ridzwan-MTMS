import json
import sqlite3


def list_urine_tests(conn: sqlite3.Connection, patient_id: str | None = None) -> list[dict]:
    if patient_id:
        rows = conn.execute(
            "SELECT * FROM urine_tests WHERE patient_id = ? ORDER BY test_date DESC",
            (patient_id,),
        ).fetchall()
    else:
        rows = conn.execute("SELECT * FROM urine_tests ORDER BY test_date DESC").fetchall()
    return [dict(r) for r in rows]


def insert_urine_test(conn: sqlite3.Connection, item: dict) -> None:
    with conn:
        conn.execute(
            """
            INSERT INTO urine_tests
            (id, patient_id, test_date, schedule_type, strips_json, summary, staff_name, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                item["id"],
                item["patient_id"],
                item["test_date"],
                item["schedule_type"],
                json.dumps(item["strips"]),
                item["summary"],
                item["staff_name"],
                item.get("notes"),
                item["created_at"],
            ),
        )


def list_lab_screenings(conn: sqlite3.Connection, patient_id: str | None = None) -> list[dict]:
    if patient_id:
        rows = conn.execute(
            "SELECT * FROM lab_screenings WHERE patient_id = ? ORDER BY test_date DESC",
            (patient_id,),
        ).fetchall()
    else:
        rows = conn.execute("SELECT * FROM lab_screenings ORDER BY test_date DESC").fetchall()
    return [dict(r) for r in rows]


def insert_lab_screening(conn: sqlite3.Connection, item: dict) -> None:
    with conn:
        conn.execute(
            """
            INSERT INTO lab_screenings
            (id, patient_id, test_date, lft_json, lft_status, lft_auto_status,
             lft_manual_override, lft_override_reason, lft_override_by,
             is_yearly_screening, next_yearly_due_date, hiv_status, hep_b_status,
             hep_c_status, tb_xray_status, tb_symptoms_json, infectious_monitoring_note,
             recorded_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                item["id"],
                item["patient_id"],
                item["test_date"],
                json.dumps(item["lft"]),
                item["lft_status"],
                item["lft_auto_status"],
                1 if item.get("lft_manual_override") else 0,
                item.get("lft_override_reason"),
                item.get("lft_override_by"),
                1 if item.get("is_yearly_screening") else 0,
                item.get("next_yearly_due_date"),
                item["hiv_status"],
                item["hep_b_status"],
                item["hep_c_status"],
                item["tb_xray_status"],
                json.dumps(item.get("tb_symptoms", [])),
                item.get("infectious_monitoring_note"),
                item["recorded_by"],
                item["created_at"],
            ),
        )
