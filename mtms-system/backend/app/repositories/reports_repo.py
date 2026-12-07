import sqlite3


def list_incident_reports(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute(
        "SELECT * FROM incident_reports ORDER BY incident_date DESC, created_at DESC"
    ).fetchall()
    return [dict(r) for r in rows]


def insert_incident_report(conn: sqlite3.Connection, rep: dict) -> None:
    with conn:
        conn.execute(
            """
            INSERT INTO incident_reports
            (id, incident_date, incident_time, category, patient_id, location, description,
             immediate_action, police_report_filed, police_report_no, status, reported_by,
             created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rep["id"],
                rep["incident_date"],
                rep["incident_time"],
                rep["category"],
                rep.get("patient_id"),
                rep["location"],
                rep["description"],
                rep["immediate_action"],
                1 if rep.get("police_report_filed") else 0,
                rep.get("police_report_no"),
                rep["status"],
                rep["reported_by"],
                rep["created_at"],
                rep["updated_at"],
            ),
        )
