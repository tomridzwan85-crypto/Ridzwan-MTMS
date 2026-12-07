def verify_ledger_chain(entries: list[dict]) -> tuple[bool, float]:
    """Verifies chronological MASUK/KELUAR running balance integrity."""
    ordered = sorted(entries, key=lambda e: (e["entry_date"], e["created_at"]))
    balance = 0.0
    for item in ordered:
        vol = float(item["volume_ml"])
        if item["entry_type"] == "MASUK":
            balance = round(balance + vol, 2)
        else:
            balance = round(balance - vol, 2)
        if balance < 0:
            return False, balance
        if abs(balance - float(item["balance_after_ml"])) > 0.05:
            return False, balance
    return True, balance
