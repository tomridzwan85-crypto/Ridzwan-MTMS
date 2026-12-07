import json
import sqlite3


def get_facility_settings(conn: sqlite3.Connection) -> dict | None:
    row = conn.execute("SELECT * FROM facility_settings WHERE id = 1").fetchone()
    if not row:
        return None
    data = dict(row)
    data["sop_config"] = json.loads(data.pop("sop_config_json", "{}"))
    return data


def update_facility_settings(conn: sqlite3.Connection, payload: dict) -> None:
    with conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO facility_settings
            (id, facility_name, facility_code, address, phone, pkd_name, jkn_name, sop_config_json, updated_at)
            VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload["facility_name"],
                payload["facility_code"],
                payload["address"],
                payload["phone"],
                payload.get("pkd_name", ""),
                payload.get("jkn_name", ""),
                json.dumps(payload.get("sop_config", {})),
                payload["updated_at"],
            ),
        )
