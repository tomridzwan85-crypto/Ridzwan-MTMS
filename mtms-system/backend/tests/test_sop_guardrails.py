from app.services.sop_guardrail_service import evaluate_missed_dose


def test_missed_dose_rules():
    assert evaluate_missed_dose(0, 80, "PPP / Jururawat")["severity"] == "safe"
    assert evaluate_missed_dose(3, 80, "PPP / Jururawat")["suggested_dose_mg"] == 40
    assert evaluate_missed_dose(3, 45, "PPP / Jururawat")["suggested_dose_mg"] == 30
    assert evaluate_missed_dose(4, 80, "Pegawai Farmasi")["blocked_for_role"] is True
    assert evaluate_missed_dose(4, 80, "Pegawai Perubatan")["blocked_for_role"] is False
    assert evaluate_missed_dose(5, 80, "Pegawai Perubatan")["severity"] == "blocked_full"
