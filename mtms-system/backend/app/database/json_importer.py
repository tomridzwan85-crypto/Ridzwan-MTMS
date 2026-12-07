import json
import sqlite3
from pathlib import Path
from .connection import get_connection, init_schema


def import_mtms_json_to_sqlite(json_path: Path, db_path: Path | None = None) -> dict[str, int]:
    """Imports an exported mtms_db_v1 JSON backup into normalized SQLite3 tables."""
    data = json.loads(json_path.read_text(encoding="utf-8"))
    conn = get_connection(db_path)
    init_schema(conn)

    counts: dict[str, int] = {}
    with conn:
        fac = data.get("facilitySettings", {})
        sop = data.get("sopConfig", {})
        conn.execute(
            """
            INSERT OR REPLACE INTO facility_settings
            (id, facility_name, facility_code, address, phone, pkd_name, jkn_name, sop_config_json, updated_at)
            VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                fac.get("facilityName", "Klinik Kesihatan"),
                fac.get("facilityCode", "KKM-001"),
                fac.get("address", ""),
                fac.get("phone", ""),
                fac.get("pkdName", ""),
                fac.get("jknName", ""),
                json.dumps(sop),
                fac.get("updatedAt", ""),
            ),
        )

        users = data.get("users", [])
        for u in users:
            conn.execute(
                """
                INSERT OR REPLACE INTO users
                (id, username, full_name, role, mmc_or_reg_no, password_hash, active, created_at, updated_at, last_login_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    u["id"],
                    u["username"],
                    u["fullName"],
                    u["role"],
                    u.get("mmcOrRegistrationNo"),
                    u["passwordHash"],
                    1 if u.get("active", True) else 0,
                    u["createdAt"],
                    u["updatedAt"],
                    u.get("lastLoginAt"),
                ),
            )
        counts["users"] = len(users)

        patients = data.get("patients", [])
        for p in patients:
            conn.execute(
                """
                INSERT OR REPLACE INTO patients
                (id, methadone_id, full_name, ic_number, dob, gender, phone, address,
                 emergency_contact_name, emergency_contact_phone, start_date, phase, status,
                 default_regimen, split_morning_mg,
                 dsm5_confirmed, consent_signed, parent_guardian_consent, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    p["id"],
                    p["methadoneId"],
                    p["fullName"],
                    p["icNumber"],
                    p["dob"],
                    p.get("gender", "Lelaki"),
                    p.get("phone", ""),
                    p.get("address", ""),
                    p.get("emergencyContactName"),
                    p.get("emergencyContactPhone"),
                    p["startDate"],
                    p["phase"],
                    p["status"],
                    p.get("defaultRegimen", "DOT"),
                    p.get("splitMorningMg"),
                    1 if p.get("dsm5Confirmed", True) else 0,
                    1 if p.get("consentSigned", True) else 0,
                    1 if p.get("parentGuardianConsent", False) else 0,
                    p["createdAt"],
                    p["updatedAt"],
                ),
            )
            rx = p.get("activePrescription", {})
            if rx:
                conn.execute(
                    """
                    INSERT OR REPLACE INTO prescriptions
                    (id, patient_id, dose_mg, prescribed_date, expiry_date, prescribed_by, notes, is_active)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
                    """,
                    (
                        f"rx_{p['id']}",
                        p["id"],
                        rx["doseMg"],
                        rx["prescribedDate"],
                        rx["expiryDate"],
                        rx["prescribedBy"],
                        rx.get("notes"),
                    ),
                )
            dbb = p.get("dbbAssessment")
            if dbb:
                conn.execute(
                    """
                    INSERT OR REPLACE INTO dbb_assessments
                    (patient_id, eligible, max_days_allowed, category, team_extension_note,
                     supporting_doc_ref, contract_signed, contract_signed_date, checklist_json,
                     approved_by, approved_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        p["id"],
                        1 if dbb.get("eligible") else 0,
                        dbb.get("maxDaysAllowed", 3),
                        dbb.get("category", "Standard (1-3 Hari)"),
                        dbb.get("teamExtensionNote"),
                        dbb.get("supportingDocRef"),
                        1 if dbb.get("contractSigned") else 0,
                        dbb.get("contractSignedDate"),
                        json.dumps(dbb.get("checklist", {})),
                        dbb.get("approvedBy"),
                        dbb.get("approvedAt"),
                    ),
                )
        counts["patients"] = len(patients)

        disp = data.get("dispensingRecords", [])
        for d in disp:
            conn.execute(
                """
                INSERT OR REPLACE INTO dispensing_records
                (id, patient_id, dispensing_type, regimen_category, mode, dose_mg, volume_ml, dilution_ml,
                 is_dilution_exempt, bottle_count, days_supply, coverage_start_date, coverage_end_date,
                 dispensed_date, dispensed_at, dispensed_by, notes, missed_days_at_dispense,
                 override_used, override_by, override_reason, is_sahur_dbb,
                 split_morning_dose_mg, split_evening_dose_mg, tca_agency_name, tca_appointment_date, tca_reference_no)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    d["id"],
                    d["patientId"],
                    d["dispensingType"],
                    d.get("regimenCategory", d["dispensingType"]),
                    d.get("mode"),
                    d["doseMg"],
                    d["volumeMl"],
                    d["dilutionMl"],
                    1 if d.get("isDilutionExempt") else 0,
                    d.get("bottleCount", 1),
                    d.get("daysSupply", 1),
                    d["coverageStartDate"],
                    d["coverageEndDate"],
                    d["dispensedDate"],
                    d["dispensedAt"],
                    d["dispensedBy"],
                    d.get("notes"),
                    d.get("missedDaysAtDispense", 0),
                    1 if d.get("overrideUsed") else 0,
                    d.get("overrideBy"),
                    d.get("overrideReason"),
                    1 if d.get("isSahurDbb") else 0,
                    d.get("splitMorningDoseMg"),
                    d.get("splitEveningDoseMg"),
                    d.get("tcaAgencyName"),
                    d.get("tcaAppointmentDate"),
                    d.get("tcaReferenceNo"),
                ),
            )
        counts["dispensingRecords"] = len(disp)

        ledger = data.get("psychotropicLedger", [])
        for l in ledger:
            conn.execute(
                """
                INSERT OR REPLACE INTO psychotropic_ledger
                (id, entry_type, entry_date, entry_time, volume_ml, strength_mg, balance_after_ml,
                 reference_no, batch_no, expiry_date, patient_id, dispensing_record_id,
                 recorded_by, notes, amendment_note_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    l["id"],
                    l["entryType"],
                    l["entryDate"],
                    l["entryTime"],
                    l["volumeMl"],
                    l["strengthMg"],
                    l["balanceAfterMl"],
                    l["referenceNo"],
                    l.get("batchNo"),
                    l.get("expiryDate"),
                    l.get("patientId"),
                    l.get("dispensingRecordId"),
                    l["recordedBy"],
                    l.get("notes"),
                    json.dumps(l["amendmentNote"]) if l.get("amendmentNote") else None,
                    l["createdAt"],
                ),
            )
        counts["psychotropicLedger"] = len(ledger)

        audits = data.get("auditLogs", [])
        for a in audits:
            conn.execute(
                """
                INSERT OR REPLACE INTO audit_logs
                (id, timestamp, user_id, user_name, role, action, module, details)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    a["id"],
                    a["timestamp"],
                    a["userId"],
                    a["userName"],
                    a["role"],
                    a["action"],
                    a["module"],
                    a["details"],
                ),
            )
        counts["auditLogs"] = len(audits)

    conn.close()
    return counts
