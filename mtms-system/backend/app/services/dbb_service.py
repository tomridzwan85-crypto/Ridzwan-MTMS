def calculate_dbb_dispensing(
    dose_mg: float,
    days: int,
    mode: str = "Standard",
    strength_mg_per_ml: float = 5.0,
) -> dict:
    safe_days = max(1, int(days))
    safe_dose = max(5.0, float(dose_mg))
    is_dilution_exempt = safe_days > 6
    recommended_dilution = 0 if is_dilution_exempt else (30 if safe_dose <= 25 else 50)

    if mode == "Split-Dose":
        bottle_count = safe_days * 2
        dose_per_bottle_mg = safe_dose / 2.0
    else:
        bottle_count = safe_days
        dose_per_bottle_mg = safe_dose

    syrup_per_bottle_ml = round(dose_per_bottle_mg / strength_mg_per_ml, 2)
    total_syrup_ml = round((safe_dose / strength_mg_per_ml) * safe_days, 2)

    return {
        "dose_mg": safe_dose,
        "days": safe_days,
        "mode": mode,
        "bottle_count": bottle_count,
        "syrup_per_bottle_ml": syrup_per_bottle_ml,
        "total_syrup_ml": total_syrup_ml,
        "recommended_dilution_per_bottle_ml": recommended_dilution,
        "is_dilution_exempt": is_dilution_exempt,
    }
