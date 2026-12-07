import sqlite3


def list_patients(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute(
        """
        SELECT p.*, rx.dose_mg, rx.prescribed_date, rx.expiry_date, rx.prescribed_by, rx.notes AS rx_notes
        FROM patients p
        LEFT JOIN prescriptions rx ON rx.patient_id = p.id AND rx.is_active = 1
        ORDER BY p.created_at DESC
        """
    ).fetchall()
    return [dict(r) for r in rows]


def get_patient(conn: sqlite3.Connection, patient_id: str) -> dict | None:
    row = conn.execute(
        """
        SELECT p.*, rx.dose_mg, rx.prescribed_date, rx.expiry_date, rx.prescribed_by, rx.notes AS rx_notes
        FROM patients p
        LEFT JOIN prescriptions rx ON rx.patient_id = p.id AND rx.is_active = 1
        WHERE p.id = ?
        """,
        (patient_id,),
    ).fetchone()
    return dict(row) if row else None


def upsert_patient(conn: sqlite3.Connection, p: dict, rx: dict) -> None:
    with conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO patients
            (id, methadone_id, full_name, ic_number, dob, gender, phone, address,
             emergency_contact_name, emergency_contact_phone, start_date, phase, status,
             default_regimen, split_morning_mg, dsm5_confirmed, consent_signed,
             parent_guardian_consent, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                p["id"],
                p["methadone_id"],
                p["full_name"],
                p["ic_number"],
                p["dob"],
                p.get("gender", "Lelaki"),
                p.get("phone", ""),
                p.get("address", ""),
                p.get("emergency_contact_name"),
                p.get("emergency_contact_phone"),
                p["start_date"],
                p["phase"],
                p["status"],
                p.get("default_regimen", "DOT"),
                p.get("split_morning_mg"),
                1 if p.get("dsm5_confirmed", True) else 0,
                1 if p.get("consent_signed", True) else 0,
                1 if p.get("parent_guardian_consent", False) else 0,
                p["created_at"],
                p["updated_at"],
            ),
        )
        conn.execute(
            "UPDATE prescriptions SET is_active = 0 WHERE patient_id = ?",
            (p["id"],),
        )
        conn.execute(
            """
            INSERT OR REPLACE INTO prescriptions
            (id, patient_id, dose_mg, prescribed_date, expiry_date, prescribed_by, notes, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                rx["id"],
                p["id"],
                rx["dose_mg"],
                rx["prescribed_date"],
                rx["expiry_date"],
                rx["prescribed_by"],
                rx.get("notes"),
                p["created_at"],
                p["updated_at"],
            ),
        )


def delete_patient(conn: sqlite3.Connection, patient_id: str) -> None:
    with conn:
        conn.execute("DELETE FROM patients WHERE id = ?", (patient_id,))
