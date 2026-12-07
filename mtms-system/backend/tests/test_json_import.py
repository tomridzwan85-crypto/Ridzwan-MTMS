import json
from pathlib import Path
from app.database.json_importer import import_mtms_json_to_sqlite


def test_json_import(tmp_path: Path):
    sample = {
        "version": 1,
        "facilitySettings": {"facilityName": "KK Test", "facilityCode": "KKM-TST", "address": "Melaka", "phone": "06-111"},
        "sopConfig": {"prescriptionValidityDays": 90},
        "users": [],
        "patients": [],
        "dispensingRecords": [],
        "psychotropicLedger": [],
        "auditLogs": [],
    }
    json_file = tmp_path / "backup.json"
    json_file.write_text(json.dumps(sample), encoding="utf-8")
    db_file = tmp_path / "mtms.db"
    counts = import_mtms_json_to_sqlite(json_file, db_file)
    assert counts["patients"] == 0
    assert db_file.exists()
