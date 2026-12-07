def evaluate_missed_dose(missed_days: int, original_dose_mg: float, role: str) -> dict:
    if missed_days <= 2:
        return {"severity": "safe", "suggested_dose_mg": original_dose_mg, "requires_override": False}
    if missed_days == 3:
        if original_dose_mg > 60:
            suggested = round(original_dose_mg * 0.5)
        elif original_dose_mg >= 30:
            suggested = 30
        else:
            suggested = original_dose_mg
        return {"severity": "warning", "suggested_dose_mg": suggested, "requires_override": False}
    if missed_days == 4:
        suggested = min(40, round(original_dose_mg * 0.5))
        return {
            "severity": "blocked_non_doctor",
            "suggested_dose_mg": suggested,
            "requires_override": True,
            "blocked_for_role": role not in ("Pegawai Perubatan", "Admin"),
        }
    return {
        "severity": "blocked_full",
        "suggested_dose_mg": min(30, max(20, round(original_dose_mg * 0.4))),
        "requires_override": True,
        "blocked_for_role": True,
    }
