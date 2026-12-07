import hashlib
import json
import sqlite3
from datetime import datetime, timezone


def _hash_pw(password: str, salt: str = "seed_admin") -> str:
    digest = hashlib.sha256(f"{salt}:{password}".encode("utf-8")).hexdigest()
    return f"sha256:{salt}:{digest}"


def ensure_seed_data(conn: sqlite3.Connection) -> None:
    now = datetime.now(timezone.utc).isoformat()
    with conn:
        existing_admin = conn.execute(
            "SELECT id FROM users WHERE username = 'admin'"
        ).fetchone()
        if not existing_admin:
            conn.execute(
                """
                INSERT INTO users (id, username, full_name, role, mmc_or_reg_no, password_hash, active, created_at, updated_at)
                VALUES ('usr_admin_seed', 'admin', 'Pentadbir Sistem MTMS', 'Admin', 'KKM-ADMIN-001', ?, 1, ?, ?)
                """,
                (_hash_pw("Admin@123"), now, now),
            )

        existing_fac = conn.execute(
            "SELECT id FROM facility_settings WHERE id = 1"
        ).fetchone()
        if not existing_fac:
            sop_json = json.dumps(
                {
                    "prescriptionValidityDays": 90,
                    "ekgThresholdMg": 100,
                    "maxWeeklyTitrationMg": 20,
                    "minDotDilutionMl": 30,
                    "methadoneStrengthMgPerMl": 5,
                    "lftUpperBounds": {
                        "alt": 40,
                        "ast": 40,
                        "alp": 120,
                        "totalBilirubin": 21,
                    },
                }
            )
            conn.execute(
                """
                INSERT INTO facility_settings
                (id, facility_name, facility_code, address, phone, pkd_name, jkn_name, sop_config_json, updated_at)
                VALUES (1, 'Klinik Kesihatan Bandar Melaka', 'KKM-MLK-001',
                        'Jalan Tun Sri Lanang, 75100 Melaka', '06-282 1400',
                        'Pejabat Kesihatan Daerah Melaka Tengah', 'Jabatan Kesihatan Negeri Melaka', ?, ?)
                """,
                (sop_json, now),
            )
