from datetime import date, timedelta


def compute_phase_schedule(start_date_iso: str, ref_date_iso: str | None = None) -> dict:
    start = date.fromisoformat(start_date_iso)
    ref = date.fromisoformat(ref_date_iso) if ref_date_iso else date.today()
    elapsed_days = max(1, (ref - start).days + 1)
    week = (elapsed_days + 6) // 7

    if week == 1:
        phase = "Induksi"
    elif week <= 4:
        phase = "Pentitratan"
    else:
        phase = "Pengekalan"

    doc_interval = 3 if week <= 2 else 7 if week <= 4 else 14 if week <= 8 else 90
    urine_interval = 7 if week <= 4 else 14 if week <= 8 else 30

    return {
        "elapsed_days": elapsed_days,
        "treatment_week": week,
        "suggested_phase": phase,
        "doctor_interval_days": doc_interval,
        "urine_interval_days": urine_interval,
        "next_doctor_due": (ref + timedelta(days=doc_interval)).isoformat(),
        "next_urine_due": (ref + timedelta(days=urine_interval)).isoformat(),
    }
