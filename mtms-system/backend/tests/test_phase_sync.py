from app.services.phase_schedule_service import compute_phase_schedule


def test_phase_sync():
    w1 = compute_phase_schedule("2026-11-28", "2026-11-30")
    assert w1["suggested_phase"] == "Induksi"
    w3 = compute_phase_schedule("2026-11-10", "2026-11-30")
    assert w3["suggested_phase"] == "Pentitratan"
    w6 = compute_phase_schedule("2026-10-15", "2026-11-30")
    assert w6["suggested_phase"] == "Pengekalan"
