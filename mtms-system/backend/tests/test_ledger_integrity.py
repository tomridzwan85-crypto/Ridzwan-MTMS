from app.services.ledger_service import verify_ledger_chain


def test_ledger_chain_valid():
    entries = [
        {"entry_type": "MASUK", "entry_date": "2026-01-01", "created_at": "2026-01-01T08:00:00Z", "volume_ml": 2000, "balance_after_ml": 2000},
        {"entry_type": "KELUAR", "entry_date": "2026-01-02", "created_at": "2026-01-02T09:00:00Z", "volume_ml": 12, "balance_after_ml": 1988},
    ]
    ok, bal = verify_ledger_chain(entries)
    assert ok is True
    assert bal == 1988.0


def test_ledger_chain_detects_mismatch():
    entries = [
        {"entry_type": "MASUK", "entry_date": "2026-01-01", "created_at": "2026-01-01T08:00:00Z", "volume_ml": 100, "balance_after_ml": 100},
        {"entry_type": "KELUAR", "entry_date": "2026-01-02", "created_at": "2026-01-02T09:00:00Z", "volume_ml": 20, "balance_after_ml": 75},
    ]
    ok, _ = verify_ledger_chain(entries)
    assert ok is False
