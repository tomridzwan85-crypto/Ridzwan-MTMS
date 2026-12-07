import sqlite3


def list_audit_logs(conn: sqlite3.Connection, limit: int = 200) -> list[dict]:
    rows = conn.execute(
        "SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT ?",
        (limit,),
    ).fetchall()
    return [dict(r) for r in rows]


def append_audit_log(conn: sqlite3.Connection, entry: dict) -> None:
    with conn:
        conn.execute(
            """
            INSERT INTO audit_logs
            (id, timestamp, user_id, user_name, role, action, module, details)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                entry["id"],
                entry["timestamp"],
                entry["user_id"],
                entry["user_name"],
                entry["role"],
                entry["action"],
                entry["module"],
                entry["details"],
            ),
        )
