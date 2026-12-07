import sqlite3


def list_dispensing_records(conn: sqlite3.Connection, patient_id: str | None = None) -> list[dict]:
    if patient_id:
        rows = conn.execute(
            "SELECT * FROM dispensing_records WHERE patient_id = ? ORDER BY dispensed_at DESC",
            (patient_id,),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM dispensing_records ORDER BY dispensed_at DESC"
        ).fetchall()
    return [dict(r) for r in rows]


def insert_dispensing_record(conn: sqlite3.Connection, rec: dict) -> None:
    with conn:
        conn.execute(
            """
            INSERT INTO dispensing_records
            (id, patient_id, prescription_id, dispensing_type, regimen_category, mode, dose_mg,
             volume_ml, dilution_ml, is_dilution_exempt, bottle_count, days_supply,
             coverage_start_date, coverage_end_date, dispensed_date, dispensed_at, dispensed_by,
             notes, missed_days_at_dispense, override_used, override_by, override_reason,
             is_sahur_dbb, split_morning_dose_mg, split_evening_dose_mg,
             tca_agency_name, tca_appointment_date, tca_reference_no)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rec["id"],
                rec["patient_id"],
                rec.get("prescription_id"),
                rec["dispensing_type"],
                rec.get("regimen_category", rec["dispensing_type"]),
                rec.get("mode"),
                rec["dose_mg"],
                rec["volume_ml"],
                rec["dilution_ml"],
                1 if rec.get("is_dilution_exempt") else 0,
                rec.get("bottle_count", 1),
                rec.get("days_supply", 1),
                rec["coverage_start_date"],
                rec["coverage_end_date"],
                rec["dispensed_date"],
                rec["dispensed_at"],
                rec["dispensed_by"],
                rec.get("notes"),
                rec.get("missed_days_at_dispense", 0),
                1 if rec.get("override_used") else 0,
                rec.get("override_by"),
                rec.get("override_reason"),
                1 if rec.get("is_sahur_dbb") else 0,
                rec.get("split_morning_dose_mg"),
                rec.get("split_evening_dose_mg"),
                rec.get("tca_agency_name"),
                rec.get("tca_appointment_date"),
                rec.get("tca_reference_no"),
            ),
        )
