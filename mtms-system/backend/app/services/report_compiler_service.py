def compile_monthly_summary(patients: list[dict], dispensing_records: list[dict], month_prefix: str) -> dict:
    month_recs = [r for r in dispensing_records if r["dispensed_date"].startswith(month_prefix)]
    dot_count = sum(1 for r in month_recs if r["dispensing_type"] == "DOT")
    dbb_count = sum(1 for r in month_recs if r["dispensing_type"] == "DBB")
    total_syrup_ml = round(sum(float(r["volume_ml"]) for r in month_recs), 2)
    return {
        "month": month_prefix,
        "active_patients": sum(1 for p in patients if p["status"] == "Aktif"),
        "dot_sessions": dot_count,
        "dbb_sessions": dbb_count,
        "total_syrup_ml": total_syrup_ml,
    }


def compile_patient_monthly_report(
    patient: dict,
    dispensing_records: list[dict],
    clinical_assessments: list[dict],
    urine_tests: list[dict],
    lab_screenings: list[dict],
    ekg_records: list[dict],
    incident_reports: list[dict],
    official_document_logs: list[dict],
    month_prefix: str,
) -> dict:
    pid = patient["id"]
    disp = [
        r
        for r in dispensing_records
        if r.get("patient_id") == pid and str(r.get("dispensed_date", "")).startswith(month_prefix)
    ]
    assessments = [
        c
        for c in clinical_assessments
        if c.get("patient_id") == pid and str(c.get("visit_date", "")).startswith(month_prefix)
    ]
    urines = [
        u
        for u in urine_tests
        if u.get("patient_id") == pid and str(u.get("test_date", "")).startswith(month_prefix)
    ]
    labs = [
        l
        for l in lab_screenings
        if l.get("patient_id") == pid and str(l.get("test_date", "")).startswith(month_prefix)
    ]
    ekgs = [
        e
        for e in ekg_records
        if e.get("patient_id") == pid and str(e.get("test_date", "")).startswith(month_prefix)
    ]
    incidents = [
        i
        for i in incident_reports
        if i.get("patient_id") == pid and str(i.get("incident_date", "")).startswith(month_prefix)
    ]
    documents = [
        d
        for d in official_document_logs
        if d.get("patient_id") == pid and str(d.get("issued_at", "")).startswith(month_prefix)
    ]
    return {
        "month": month_prefix,
        "patient": patient,
        "summary": {
            "dot_sessions": sum(1 for r in disp if r.get("dispensing_type") == "DOT"),
            "dbb_sessions": sum(1 for r in disp if r.get("dispensing_type") == "DBB"),
            "dbb_bottles_total": sum(int(r.get("bottle_count", 0)) for r in disp if r.get("dispensing_type") == "DBB"),
            "total_syrup_ml": round(sum(float(r.get("volume_ml", 0)) for r in disp), 2),
            "follow_up_count": len(assessments),
            "urine_count": len(urines),
            "lab_count": len(labs),
            "ekg_count": len(ekgs),
            "incident_count": len(incidents),
            "document_count": len(documents),
        },
        "dispensing_records": disp,
        "clinical_assessments": assessments,
        "urine_tests": urines,
        "lab_screenings": labs,
        "ekg_records": ekgs,
        "incident_reports": incidents,
        "official_document_logs": documents,
    }
